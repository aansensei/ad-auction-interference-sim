import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const git = (...args: string[]) => execFileSync('git', args, { cwd: here, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

// the day the disclaimer's words last changed, empty when git cannot tell
export function disclaimerDate(): string {
  try {
    // a shallow clone only knows its newest commit, which would give a false date
    if (git('rev-parse', '--is-shallow-repository') !== 'false') return '';
    const day = git('log', '-1', '--format=%cs', '-G^(export const intro|  \\[")', '--', 'src/data/disclaimer.ts');
    return day && new Date(day).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
  } catch {
    return '';
  }
}
