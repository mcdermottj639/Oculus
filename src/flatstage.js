// Stands in for the WebGL renderer in a browser that cannot draw 3D. The panels are
// ordinary 2D canvases, so the launcher, the room buttons and the flat preview all work
// without it. Nothing here can start a headset session: every XR call is inert.
import { Group } from 'three';

export function flatStage() {
  const nothing = () => {};
  return {
    domElement: document.createElement('canvas'),
    capabilities: { getMaxAnisotropy: () => 1 },
    // Panel.patch() looks its texture up here. Finding none, it repaints the whole panel.
    properties: { get: () => ({}) },
    getContext: () => null,
    setPixelRatio: nothing,
    setSize: nothing,
    setClearColor: nothing,
    render: nothing,
    setAnimationLoop(tick) {
      const next = (t) => {
        requestAnimationFrame(next);
        tick(t);
      };
      requestAnimationFrame(next);
    },
    xr: {
      isPresenting: false,
      getController: () => new Group(),
      setFramebufferScaleFactor: nothing,
      setReferenceSpaceType: nothing,
      setFoveation: nothing,
      setSession: () => Promise.reject(Error('This browser cannot draw 3D')),
    },
  };
}
