import type { Receipt } from '../../lib/receipt';

const font = (weight: number, size: number) => `${weight} ${size}px -apple-system, BlinkMacSystemFont, "Inter Variable", system-ui, sans-serif`;
const ink = '#1d1d1f', soft = '#6e6e73', orange = '#b43f00';
const width = 1080, paperX = 90, paperWidth = width - paperX * 2, textX = paperX + 56, textWidth = paperWidth - 112;

// draws the text, smaller if needed, so a long amount never leaves the paper
function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, weight: number, size: number, colour: string, max: number, align: CanvasTextAlign = 'left') {
  ctx.font = font(weight, size);
  const wide = ctx.measureText(text).width;
  if (wide > max) ctx.font = font(weight, size * max / wide);
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = (lines[lines.length - 1] + ' ' + word).trim();
    if (ctx.measureText(next).width > max && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

// the metal card, silver for the old version and orange for the new one
function card(ctx: CanvasRenderingContext2D, y: number, height: number, seam: number) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(paperX, y, paperWidth, height, 32);
  ctx.clip();
  const metal = (from: string, to: string) => {
    const fill = ctx.createLinearGradient(paperX, y, paperX + paperWidth * .45, y + height * 2);
    fill.addColorStop(0, from);
    fill.addColorStop(1, to);
    return fill;
  };
  const cut = paperX + paperWidth * seam / 100;
  ctx.fillStyle = metal('#f4f4f5', '#c2c4c8');
  ctx.fillRect(paperX, y, cut - paperX, height);
  ctx.fillStyle = metal('#ff9a55', '#f26a1b');
  ctx.fillRect(cut, y, paperX + paperWidth - cut, height);
  // brushed metal: thin light and dark hairlines
  for (let line = 0; line < height; line += 3) {
    ctx.fillStyle = line % 2 ? 'rgb(255 255 255 / .16)' : 'rgb(0 0 0 / .035)';
    ctx.fillRect(paperX, y + line, paperWidth, 1);
  }
  ctx.restore();
  write(ctx, 'Same Wallet', paperX + 48, y + 78, 600, 40, ink, paperWidth - 96);
}

export async function receiptImage(receipt: Receipt, date: string) {
  await Promise.all([400, 600].map(weight => document.fonts.load(`${weight} 40px "Inter Variable"`)));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = font(600, 46);
  const verdict = wrap(ctx, receipt.verdict, textWidth);
  const rowHeight = (note: string) => note ? 138 : 100;
  const paperTop = 320;
  const paperHeight = 96 + receipt.rows.reduce((sum, row) => sum + rowHeight(row.note), 0) + verdict.length * 58 + 120;
  canvas.width = width;
  canvas.height = paperTop + paperHeight + 90;
  ctx.fillStyle = '#f5f5f7';
  ctx.fillRect(0, 0, width, canvas.height);
  card(ctx, 72, 220, receipt.seam);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(paperX, paperTop);
  ctx.lineTo(paperX + paperWidth, paperTop);
  // torn bottom edge
  const teeth = 30, tooth = paperWidth / teeth;
  ctx.lineTo(paperX + paperWidth, paperTop + paperHeight);
  for (let i = 0; i < teeth; i++) {
    ctx.lineTo(paperX + paperWidth - (i + .5) * tooth, paperTop + paperHeight + 18);
    ctx.lineTo(paperX + paperWidth - (i + 1) * tooth, paperTop + paperHeight);
  }
  ctx.fill();
  const rule = (y: number) => {
    ctx.strokeStyle = '#c7c7cc';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(textX, y);
    ctx.lineTo(textX + textWidth, y);
    ctx.stroke();
  };
  let y = paperTop + 64;
  write(ctx, 'Your A/B test check', textX, y, 600, 34, ink, textWidth * .65);
  write(ctx, date, textX + textWidth, y, 400, 28, soft, textWidth * .3, 'right');
  y += 32;
  rule(y);
  for (const row of receipt.rows) {
    write(ctx, row.label, textX, y + 62, 400, 32, ink, textWidth * .45);
    write(ctx, row.value, textX + textWidth, y + 64, 600, 44, row.accent ? orange : ink, textWidth * .52, 'right');
    if (row.note) write(ctx, row.note, textX, y + 108, 400, 26, soft, textWidth);
    y += rowHeight(row.note);
    rule(y);
  }
  y += 24;
  for (const line of verdict) {
    y += 58;
    write(ctx, line, textX, y, 600, 46, ink, textWidth);
  }
  write(ctx, receipt.note, textX, y + 58, 400, 28, soft, textWidth);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('No picture')), 'image/png'));
}
