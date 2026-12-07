// Words for the small rewards. Pure, so the wording can be tested without a DOM.
import type { Reward } from '../game/state';

const pct = (share: number) => (share === 0.5 ? 'halfway' : `${Math.round(share * 100)}% done`);

/** One short line for everything a placement earned, or '' if it earned nothing. */
export function rewardText(rewards: readonly Reward[], boxLabel: (b: number) => string): string {
  const parts: string[] = [];
  const segs = rewards.filter((r) => r.kind === 'segment');
  if (segs.length) {
    const lines = segs.length > 1 ? 'Row and column' : segs[0].line === 'row' ? 'Row' : 'Column';
    parts.push(`${lines} done in ${boxLabel(segs[0].box)}`);
  }
  for (const r of rewards) {
    if (r.kind === 'boxMilestone') parts.push(`${boxLabel(r.box)} ${pct(r.share)}`);
  }
  for (const r of rewards) {
    if (r.kind === 'placements') parts.push(`${r.count} placed`);
  }
  return parts.join(' · ');
}
