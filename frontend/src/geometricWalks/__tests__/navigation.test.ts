import { describe, expect, it } from 'vitest';
import { APP_TAB_PATHS, getAppTabForLocation } from '../../navigation/urlNavigation';

describe('Geometric Walks links', () => {
  it('recognizes the canonical page, both sections, and the published spheroid URL', () => {
    expect(APP_TAB_PATHS.spheroidwalk).toBe('/geometric-walks');
    for (const url of ['/geometric-walks', '/geometric-walks?walk=spheroid', '/geometric-walks?walk=lqc', '/spheroid-walk', '/spheroid-walk/']) expect(getAppTabForLocation(url)).toBe('spheroidwalk');
  });
});
