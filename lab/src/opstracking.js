// Local marks never alter the scheduler or its verification status. Store only
// compact identifiers, flags and revision fingerprints. No copied task text.
function hash(parts) {
  let a = 2166136261,
    b = 5381;
  for (const c of JSON.stringify(parts)) {
    const n = c.codePointAt(0);
    a = Math.imul(a ^ n, 16777619);
    b = Math.imul(b, 33) ^ n;
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}
export function identity(row) {
  return row.group
    ? hash(['run', row.area, row.name])
    : row.key
      ? hash(['action', row.key])
      : hash(['queue', row.who, row.title]);
}
function revision(row) {
  return row.group
    ? hash([row.group, row.last, row.status, row.cadence])
    : hash([row.who, row.title, row.note, row.checkNote, row.checkedAt, row.desc, row.steps]);
}
export function makeMarks(prefix, storage = () => globalThis.localStorage) {
  const key = prefix + 'ops.marks.v1',
    items = new Map();
  let temporary = false;
  try {
    const rows = JSON.parse(storage().getItem(key) || '[]');
    if (Array.isArray(rows))
      for (const entry of rows.slice(-512)) {
        const [id, pin, read] = Array.isArray(entry) ? entry : [];
        if (
          typeof id === 'string' &&
          /^[0-9a-f]{16}$/.test(id) &&
          typeof pin === 'boolean' &&
          (read === null || (typeof read === 'string' && /^[0-9a-f]{16}$/.test(read)))
        )
          items.set(id, [pin, read]);
      }
  } catch {
    temporary = true;
  }
  function status(row) {
    const [pin = false, read = null] = items.get(identity(row)) || [];
    return { pin, reviewed: read === revision(row), changed: !!read && read !== revision(row) };
  }
  function toggle(row, kind) {
    if (kind !== 'pin' && kind !== 'review') return;
    const id = identity(row),
      old = items.get(id) || [false, null];
    const pin = kind === 'pin' ? !old[0] : old[0];
    const read = kind === 'review' ? (status(row).reviewed ? null : revision(row)) : old[1];
    items.delete(id);
    if (pin || read) items.set(id, [pin, read]);
    while (items.size > 512) items.delete(items.keys().next().value);
    try {
      storage().setItem(key, JSON.stringify([...items].map(([k, v]) => [k, ...v])));
      temporary = false;
    } catch {
      temporary = true;
    }
  }
  return {
    status,
    toggle,
    get local() {
      return temporary ? 'This session only' : 'This device only';
    },
  };
}
