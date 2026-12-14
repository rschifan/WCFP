import { describe, expect, it } from 'vitest';
import { formatCountMaxDigits } from './format';

describe('formatCountMaxDigits', () => {
	it('moves to the next unit when rounding reaches it', () => {
		expect(formatCountMaxDigits(999_950)).toBe('1M');
		expect(formatCountMaxDigits(999_949)).toBe('999.9k');
		expect(formatCountMaxDigits(12_345)).toBe('12.3k');
		expect(formatCountMaxDigits(9_999)).toBe('9,999');
	});
});
