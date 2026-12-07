import { describe, expect, it } from 'vitest';
import { rewardText } from '../src/ui/rewardText';

const label = (b: number) => `Box ${b}`;

describe('reward text', () => {
  it('is empty when nothing was earned', () => {
    expect(rewardText([], label)).toBe('');
  });

  it('names the segment and its box', () => {
    expect(rewardText([{ kind: 'segment', box: 3, line: 'row', index: 1 }], label)).toBe('Row done in Box 3');
    expect(rewardText([{ kind: 'segment', box: 3, line: 'column', index: 20 }], label)).toBe('Column done in Box 3');
  });

  it('joins a row, a column, a milestone and a count into one line', () => {
    expect(
      rewardText(
        [
          { kind: 'segment', box: 7, line: 'row', index: 6 },
          { kind: 'segment', box: 7, line: 'column', index: 8 },
          { kind: 'boxMilestone', box: 7, share: 0.75 },
          { kind: 'placements', count: 50 },
        ],
        label,
      ),
    ).toBe('Row and column done in Box 7 · Box 7 75% done · 50 placed');
  });

  it('calls 50% halfway', () => {
    expect(rewardText([{ kind: 'boxMilestone', box: 0, share: 0.5 }], label)).toBe('Box 0 halfway');
  });
});
