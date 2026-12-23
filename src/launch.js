// What the launcher says about a headset, and how long it looks for one.
// A browser may have no WebXR, may refuse it, or may never answer. None of these
// may leave "Checking for a headset…" on the screen.
export const HEADSET_WAIT_MS = 5000;

// Calls tell() with what is known so far: { ar, vr } once the browser answers, or
// { slow: true } when it has not answered in time. A late "yes" still gets through.
export async function findHeadset(xr, tell, wait = HEADSET_WAIT_MS) {
  if (typeof xr?.isSessionSupported !== 'function') return tell({ ar: false, vr: false });
  const known = {};
  const timer = setTimeout(() => tell({ ...known, slow: true }), wait);
  const ask = async (mode, key) => {
    try {
      known[key] = !!(await xr.isSessionSupported(mode));
    } catch {
      known[key] = false;
    }
    if (known[key] || ('ar' in known && 'vr' in known)) {
      clearTimeout(timer);
      tell({ ...known });
    }
  };
  await Promise.all([ask('immersive-ar', 'ar'), ask('immersive-vr', 'vr')]);
}

// draws: false when this browser cannot draw 3D (no WebGL).
export function launcherStatus({ ar, vr, slow } = {}, draws = true) {
  if (ar || vr)
    return draws
      ? { found: true, title: 'Headset ready.', note: '' }
      : {
          found: false,
          title: '3D did not start.',
          note: 'Reload this page to enter the headset view. The preview still shows every panel.',
        };
  return {
    found: false,
    title: 'No headset found',
    note: slow
      ? 'Nothing answered in 5 seconds. Open the preview, or try Enter Skyline anyway.'
      : draws
        ? 'Open the preview here, or open this page in the Quest browser.'
        : 'This browser cannot draw the 3D room. The preview shows its panels instead.',
  };
}
