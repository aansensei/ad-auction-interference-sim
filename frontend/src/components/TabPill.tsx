import { useState, type CSSProperties } from 'react';
import './TabPill.css';

// the moving part of a tab control: the edge facing the new tab goes first, the other edge catches up
export default function TabPill({ at, columns, rows = 1 }: { at: number; columns: number; rows?: number }) {
  const [move, setMove] = useState({ at, right: true, below: true });
  const x = at % columns, y = Math.floor(at / columns);
  if (move.at !== at) setMove({ at, right: x > move.at % columns, below: y > Math.floor(move.at / columns) });
  return <i aria-hidden="true" className={'tab-pill' + (move.right ? ' to-right' : '') + (move.below ? ' to-below' : '')} style={{
    '--columns': columns, '--rows': rows, '--x': x, '--y': y,
    '--pill-l': x * 100 + '%', '--pill-r': (x + 1) * 100 + '%', '--pill-t': y * 100 + '%', '--pill-b': (y + 1) * 100 + '%',
  } as CSSProperties} />;
}
