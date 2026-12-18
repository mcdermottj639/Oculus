// Temporary reading layouts never change the user's room placements.
// Distances are metres relative to the recentered eye. Keep the lower
// panel inside the dock's horizontal clearance on either handedness.
// Jack found 1.2-1.5 m too close in the headset (Dec 10 2026). Reading views
// now sit about 1.8-1.9 m away, with widths scaled by the same ratio so each
// screen covers the same angle and text reads the same size.
export const FOCUS_DISTANCE = 1.8;
export const pairs = {
  invest: {
    hero: [0, 0.93, -1.85, 2.35],
    desk: [0, 0.05, -1.85, 2.02],
  },
  sports: {
    board: [0, 0.66, -1.85, 1.975],
    sportsdesk: [0, -0.37, -1.85, 1.925],
  },
  ops: {
    needs: [-0.98, 0.18, -1.59, 1.125, 0.46],
    health: [0.6, 0.18, -1.78, 1.885, -0.25],
  },
  study: {
    deck: [-0.695, 0.15, -1.716, 1.456, 0.32],
    session: [0.774, 0.15, -1.716, 1.275, -0.37],
  },
};

// Fit the whole Skyline arc in the browser. Headset cameras always use
// their tracked pose. A narrower phone can still open each full-size panel.
export function previewFrame(room, aspect, paired, focused, scale = 1) {
  const fit = (vertical, halfWidth) =>
    Math.min(145, Math.max(vertical, (360 / Math.PI) * Math.atan(halfWidth / aspect)));
  if (focused) return { position: [0, 1.2, 0], fov: fit(74, 0.83 * scale) };
  if (paired) return { position: [0, 1.2, 0], fov: fit(room === 'sports' ? 81 : 72, room === 'ops' ? 1.2 : 1.04) };
  if (room === 'study') return { position: [0.42, 1.57, 0.55], fov: fit(54, 0.95) };
  return { position: [0, 1.57, 1.03], fov: fit(76, 1.43) };
}

// Keep the lower edge of a focused screen above the worktop, including
// at maximum zoom. Passthrough has no virtual desk to clear.
export function readingPose(id, aspect, scale, passthrough = false) {
  const wide = ['board', 'health', 'hero', 'desk', 'sportsdesk'].includes(id);
  // 1.82 and 1.14 m at the earlier 1.22 m, kept at the same angular size.
  const width = ((wide ? 1.82 : 1.14) * scale * FOCUS_DISTANCE) / 1.22;
  const rise = passthrough ? 0.04 : Math.max(0.04, (width * aspect) / 2 - 0.39);
  return { width, rise };
}

// A second reading preset for the two side monitors. The centre gap is
// preserved even on the widest pair. Never write these poses to storage.
function sidePair(left, right, width) {
  return {
    [left]: [-0.695, 0.35, -1.72, width, 0.38],
    [right]: [0.695, 0.35, -1.72, width, -0.38],
  };
}
export const sidePairs = {
  invest: sidePair('apex', 'agentic', 1.32),
  ops: sidePair('needs', 'today', 1.38),
  sports: sidePair('league', 'game', 1.32),
};

// A temporary reading path is local to this room and session, never part of saved poses.
// Programmatic jumps (including changing scale) retain the origin. Only activating
// the focused panel again goes back. An explicit Room action always leaves reading mode.
export function focusTransition(view, id, toggle = false) {
  const origin = view.paired
    ? { room: view.dock, side: view.sideView }
    : view.focus && view.focusOrigin?.room === view.dock ? view.focusOrigin : null;
  const returning = !!id && toggle && view.focus === id;
  if (!id || returning) {
    const paired = returning && !!origin;
    return { focus: null, paired, sideView: paired && origin.side, focusOrigin: null };
  }
  return { focus: id, paired: false, sideView: false, focusOrigin: origin };
}

// Keep a custom saved size reachable even between the quick stops.
// The set and order stay fixed as a pointer moves between sizes.
export function readingSizes(saved) {
  const home = Math.round(saved * 100);
  return [...new Set([80, 100, 110, 125, home])].sort((a, b) => a - b)
    .map(percent => ({ percent, label: percent + '%' + (percent === home ? ' saved' : '') }));
}
