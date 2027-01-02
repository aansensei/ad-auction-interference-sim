import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { animate, useMotionValue, useReducedMotion, useTransform, type MotionValue } from 'motion/react';
import { div as MotionDiv } from 'motion/react-m';
import WalletCard from '../../components/WalletCard/WalletCard';
import { useSeen } from '../../motion/useSeen';
import './BuildMap.css';

type Point = [number, number];
type RouteId = 'numbers' | 'service';
type Stop = { id: string; title: string; text: string; x?: number; row: number };

const routes: { id: RouteId; label: string; stops: Stop[] }[] = [
  { id: 'numbers', label: 'The numbers on this site', stops: [
    { id: 'market', title: 'A made up market', text: 'visitors, advertisers, budgets', x: 11, row: 1 },
    { id: 'simulator', title: 'Simulator', text: 'two worlds, four tests', row: 4 },
    { id: 'analytics', title: 'Analytics', text: 'each test against the truth', x: 76, row: 5 },
    { id: 'website', title: 'This website', text: 'reads saved numbers', x: 92, row: 6 },
  ] },
  { id: 'service', label: 'The experiment service', stops: [
    { id: 'setup', title: 'Send a setup', text: 'API', x: 5.5, row: 1 },
    { id: 'queue', title: 'Job queue', text: 'Postgres', x: 18.5, row: 2 },
    { id: 'worker', title: 'Worker', text: 'takes one run', x: 30, row: 3 },
    { id: 'simulator', title: 'Simulator', text: 'the same engine, one setup per run', row: 4 },
    { id: 'results', title: 'Results', text: 'revenue lift per auction and range, if available', x: 92, row: 6 },
  ] },
];

type Track = { points: Point[]; dots: Record<string, Point>; vertical: boolean; width: number; height: number };
type Tracks = Record<RouteId, Track>;

function pointAt(points: Point[], progress: number): Point {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let travel = lengths.reduce((a, b) => a + b, 0) * progress;
  for (let i = 0; i < lengths.length; i++) {
    if (travel <= lengths[i] && lengths[i]) {
      const t = travel / lengths[i], a = points[i], b = points[i + 1];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    travel -= lengths[i];
  }
  return points[points.length - 1];
}

function readTracks(stage: HTMLElement): Tracks {
  const bounds = stage.getBoundingClientRect();
  const card = stage.querySelector('.build-map-card')!.getBoundingClientRect();
  const cx = card.left - bounds.left + card.width / 2, cy = card.top - bounds.top + card.height / 2;
  const vertical = getComputedStyle(stage).display === 'grid';
  const dot = (id: string): Point => {
    const r = stage.querySelector(`[data-map-stop="${id}"] .build-map-dot`)!.getBoundingClientRect();
    return [r.left - bounds.left + r.width / 2, r.top - bounds.top + r.height / 2];
  };
  const track = (route: typeof routes[number]): Track => {
    const dots = Object.fromEntries(route.stops.filter(s => s.id !== 'simulator').map(s => [s.id, dot(s.id)]));
    const before = route.id === 'numbers' ? dots.market : dots.worker;
    const after = route.id === 'numbers' ? dots.analytics : dots.results;
    const first = route.id === 'numbers' ? dots.market : dots.setup;
    const last = route.id === 'numbers' ? dots.website : dots.results;
    const sign = route.id === 'numbers' ? -1 : 1;
    let points: Point[];
    if (vertical) {
      const inside = cx + sign * card.width * .19;
      const top = cy - card.height / 2 - 6, bottom = cy + card.height / 2 + 6;
      const a = Math.abs(before[0] - inside), b = Math.abs(after[0] - inside);
      points = [first, [before[0], top - a], [inside, top], [inside, bottom], [after[0], bottom + b], last];
    } else {
      const inside = cy + sign * card.height * .21;
      const left = cx - card.width / 2 - 12, right = cx + card.width / 2 + 12;
      const a = Math.abs(before[1] - inside), b = Math.abs(after[1] - inside);
      points = [first, [left - a, before[1]], [left, inside], [right, inside], [right + b, after[1]], last];
    }
    return { points, dots, vertical, width: bounds.width, height: bounds.height };
  };
  return { numbers: track(routes[0]), service: track(routes[1]) };
}

function RouteArt({ track, progress, id, quiet }: { track: Track; progress: MotionValue<number>; id: RouteId; quiet: boolean }) {
  const pos = useTransform(progress, p => pointAt(track.points, p));
  const x = useTransform(pos, p => p[0]);
  const y = useTransform(pos, p => p[1]);
  const opacity = useTransform(progress, [0, .015, .97, 1], [0, 1, 1, 0]);
  const clip = useTransform(pos, p => track.vertical
    ? `inset(0 0 ${Math.max(0, track.height - p[1] - 12)}px 0)`
    : `inset(0 ${Math.max(0, track.width - p[0] - 12)}px 0 0)`);
  const d = track.points.map(([px, py], i) => `${i ? 'L' : 'M'}${px} ${py}`).join(' ');
  return <div className={'build-map-art ' + id + (quiet ? ' quiet' : '')} aria-hidden="true">
    <MotionDiv className="build-map-rail-reveal" style={{ clipPath: clip }}>
      <svg width="100%" height="100%" viewBox={`0 0 ${track.width} ${track.height}`}>
        <path className="build-map-rail" d={d} />
        {Object.entries(track.dots).map(([key, [px, py]]) => <circle key={key} cx={px} cy={py} r="8" className="build-map-ring" />)}
      </svg>
    </MotionDiv>
    <MotionDiv className="build-map-traveler" style={{ x, y, opacity }}><WalletCard seam={100} line={false} /></MotionDiv>
  </div>;
}

function Station({ stop, track, progress }: { stop: Stop; track?: Track; progress: MotionValue<number> }) {
  const opacity = useTransform(progress, p => {
    if (p === 1 || !track) return 1;
    const axis = track.vertical ? 1 : 0;
    const position = pointAt(track.points, p)[axis], target = track.dots[stop.id]?.[axis] ?? position;
    return Math.max(0, Math.min(1, (position - target + 8) / 16));
  });
  if (stop.id === 'simulator') return <li className="sr-only" style={{ gridRow: stop.row }}><b>{stop.title}</b> {stop.text}</li>;
  return <li className="build-map-stop" data-map-stop={stop.id} style={{ '--x': `${stop.x}%`, gridRow: stop.row } as CSSProperties}>
    <span className="build-map-dot" aria-hidden="true" />
    <MotionDiv className="build-map-label" style={{ opacity }}><b>{stop.title}</b><span className="cap">{stop.text}</span></MotionDiv>
  </li>;
}

export default function BuildMap() {
  const [ref, seen] = useSeen<HTMLElement>(0.3);
  const stage = useRef<HTMLDivElement>(null);
  const [tracks, setTracks] = useState<Tracks>();
  const [active, setActive] = useState<RouteId | null>(null);
  const [replay, setReplay] = useState(0);
  const reduced = useReducedMotion();
  const numbers = useMotionValue(reduced ? 1 : 0), service = useMotionValue(reduced ? 1 : 0);
  const select = (id: RouteId) => { setActive(id); setReplay(n => n + 1); };
  useLayoutEffect(() => {
    const el = stage.current!;
    const measure = () => setTracks(readTracks(el));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(el.querySelector('.build-map-card')!);
    el.querySelectorAll('.build-map-stop').forEach(stop => observer.observe(stop));
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!seen) return;
    const selected = replay ? (active === 'numbers' ? numbers : service) : null;
    const values = selected ? [selected] : [numbers, service];
    if (selected) (selected === numbers ? service : numbers).jump(1);
    if (reduced || document.hidden) { values.forEach(v => v.jump(1)); return; }
    values.forEach(v => { if (v.get() === 1) v.jump(0); });
    const animations = values.map(v => animate(v, 1, { duration: 1.15 * (1 - v.get()), ease: 'linear' }));
    const finish = () => { animations.forEach(a => a.stop()); values.forEach(v => v.jump(1)); };
    const observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) finish(); });
    observer.observe(stage.current!);
    const visibility = () => { if (document.hidden) finish(); };
    document.addEventListener('visibilitychange', visibility);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', visibility); animations.forEach(a => a.stop()); };
  }, [seen, replay, active, reduced, numbers, service]);
  return <div className="about-row build-map-row">
    <h2 className="d3">How it is built</h2>
    <figure className="build-map" ref={ref}>
      {routes.map(route => <button key={route.id} id={`build-map-${route.id}`} type="button" className={`button light build-map-route ${route.id}`}
        aria-pressed={active === route.id} onClick={() => select(route.id)} onFocus={event => { if (event.currentTarget.matches(':focus-visible')) select(route.id); }}>
        <span className="build-map-key" aria-hidden="true" />{route.label}
      </button>)}
      <div className="build-map-stage" ref={stage}>
        {routes.map(route => <ol key={route.id} role="list" aria-labelledby={`build-map-${route.id}`} className={`build-map-list ${route.id}${active !== null && active !== route.id ? ' quiet' : ''}`}>
          {route.stops.map(stop => <Station key={stop.id} stop={stop} track={tracks?.[route.id]} progress={route.id === 'numbers' ? numbers : service} />)}
        </ol>)}
        {tracks && routes.map(route => <RouteArt key={route.id} id={route.id} track={tracks[route.id]} progress={route.id === 'numbers' ? numbers : service} quiet={active !== null && active !== route.id} />)}
        <div className="build-map-transfer" aria-hidden="true"><WalletCard seam={50} className="build-map-card"><div className="build-map-card-copy"><b>Simulator</b><span>two worlds, four tests</span></div></WalletCard></div>
      </div>
      <figcaption className="cap build-map-note">The service runs on your own computer. It is not online, and this website does not call it.</figcaption>
    </figure>
  </div>;
}

