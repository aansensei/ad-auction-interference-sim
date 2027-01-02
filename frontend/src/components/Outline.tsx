import type { CSSProperties } from 'react';
import './Outline.css';

const shapes = {
  'wall-space': { marks: 50, columns: 10, phone: 5, light: false },
  'call-map-space': { marks: 12, columns: 3, phone: 3, light: false },
  'balance-space': { marks: 7, columns: 6, phone: 6, light: true },
  'findings-space': { marks: 4, columns: 4, phone: 4, light: true },
};
export type Space = keyof typeof shapes;

export default function Outline({ space }: { space: Space }) {
  const { marks, columns, phone, light } = shapes[space];
  return <div className={`${space} chart-outline${light ? ' chart-outline-light' : ''}`} aria-hidden="true"><b /><b />
    <div className="chart-outline-marks" style={{ '--columns': columns, '--phone': phone } as CSSProperties}>{Array.from({ length: marks }, (_, i) => <i key={i} />)}</div>
  </div>;
}
