// Aggregate only the sanitized public plan and the paper file's matched five-session grades.
const validWeight = (w) => Number.isFinite(w) && w > 0 && w <= 100;
export function allocation(names) {
  const groups = new Map(),
    seen = new Set(),
    rows = [];
  let invalid = 0;
  for (const r of names || []) {
    if (!r?.ticker || seen.has(r.ticker) || !validWeight(r.weightPct)) {
      if (r?.weightPct !== 0) invalid++;
      continue;
    }
    seen.add(r.ticker);
    const sector = String(r.sector || '').trim() || 'Unclassified';
    if (!groups.has(sector)) groups.set(sector, { sector, weightPct: 0, members: [] });
    const group = groups.get(sector);
    group.weightPct += r.weightPct;
    group.members.push(r);
    rows.push(r);
  }
  const desc = (a, b) => b.weightPct - a.weightPct;
  const sectors = [...groups.values()].sort(desc);
  for (const g of sectors) g.members.sort(desc);
  const sum = (list) => list.reduce((v, r) => v + r.weightPct, 0);
  return { rows: rows.sort(desc), sectors, total: sum(rows), top: sum(rows.slice(0, 3)), invalid };
}
export function paperGrades(positions) {
  const rows = (positions || [])
    .filter((r) => r.mark?.horizon === 5 && [r.mark.ret, r.mark.spyRet, r.mark.alpha].every(Number.isFinite))
    .sort((a, b) => b.mark.alpha - a.mark.alpha);
  const n = rows.length;
  const avg = (field) => (n ? rows.reduce((s, r) => s + r.mark[field], 0) / n : null);
  return {
    rows,
    n,
    wins: rows.filter((r) => r.mark.alpha > 0).length,
    ret: avg('ret'),
    spy: avg('spyRet'),
    edge: avg('alpha'),
  };
}
