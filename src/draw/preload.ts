// The drawing board is a big chunk (Excalidraw), loaded only on #/draw. Pointing at the way in starts the download early.
export const loadDrawScreen = () => import('./DrawScreen');
export const preloadDrawScreen = () => { void loadDrawScreen().catch(() => {}); };
