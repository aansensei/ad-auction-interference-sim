type Bounds = { top: number; height: number; viewport: number };

export function observeScroll(element: HTMLElement, update: (y: number, bounds: Bounds, active: boolean) => void) {
  let bounds: Bounds;
  const scroll = () => {
    const y = window.scrollY;
    const active = !document.hidden && y < bounds.top + bounds.height && y + bounds.viewport > bounds.top;
    update(y, bounds, active);
  };
  function measure() {
    const rect = element.getBoundingClientRect();
    bounds = { top: rect.top + window.scrollY, height: rect.height, viewport: window.innerHeight };
    scroll();
  }
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(element);
  observer.observe(document.body);
  window.addEventListener('resize', measure);
  window.addEventListener('scroll', scroll, { passive: true });
  document.addEventListener('visibilitychange', scroll);
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', measure);
    window.removeEventListener('scroll', scroll);
    document.removeEventListener('visibilitychange', scroll);
  };
}
