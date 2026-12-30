// Reports the top-edge color of the current screen so the mobile web shell
// can tint the browser chrome (Android address bar / status area) and the
// page background behind the app to match. Without this, the area above the
// web viewport shows as a pale band that clashes with the scene on phones.
export function setWebChromeColor(color: string): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as { __capyChromeColor?: string };
  if (w.__capyChromeColor === color) return;
  w.__capyChromeColor = color;
  window.dispatchEvent(new CustomEvent('capy:chrome-color', { detail: color }));
}
