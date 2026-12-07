import { describe, expect, it } from 'vitest';
import { boxDirection, boxLabel, boxPlace } from '../src/ui/boxNames';

describe('box names', () => {
  it('numbers boxes 1 to 36 in reading order and says where they sit', () => {
    expect(boxLabel(0)).toBe('Box 1');
    expect(boxLabel(7)).toBe('Box 8');
    expect(boxLabel(35)).toBe('Box 36');
    expect(boxPlace(7)).toBe('row 2, column 2 of the map');
    expect(boxPlace(35)).toBe('row 6, column 6 of the map');
  });

  it('describes the way from one box to another in box steps', () => {
    expect(boxDirection(7, 7)).toBe('here');
    expect(boxDirection(0, 1)).toBe('1 box right');
    expect(boxDirection(5, 2)).toBe('3 boxes left');
    expect(boxDirection(0, 12)).toBe('2 boxes down');
    expect(boxDirection(14, 8)).toBe('1 box up');
    expect(boxDirection(0, 13)).toBe('1 box right and 2 down');
    expect(boxDirection(35, 21)).toBe('2 boxes left and 2 up');
  });
});
