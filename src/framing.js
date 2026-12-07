// Temporary reading layouts never change the user's room placements.
// Distances are metres relative to the recentered eye. Keep the lower
// panel inside the dock's horizontal clearance on either handedness.
export const pairs = {
  invest: {
    hero: [0, 0.65, -1.45, 1.84],
    desk: [0, -0.04, -1.45, 1.58],
  },
  sports: {
    board: [0, 0.47, -1.51, 1.61],
    sportsdesk: [0, -0.37, -1.51, 1.57],
  },
  ops: {
    needs: [-0.84, 0.105, -1.36, 0.96, 0.46],
    health: [0.515, 0.105, -1.52, 1.61, -0.25],
  },
  study: {
    deck: [-0.535, 0.06, -1.32, 1.12, 0.32],
    session: [0.595, 0.06, -1.32, 0.98, -0.37],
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
  const width = (wide ? 1.82 : 1.14) * scale;
  const rise = passthrough ? 0.04 : Math.max(0.04, (width * aspect) / 2 - 0.39);
  return { width, rise };
}
