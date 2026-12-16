import { describe, expect, it } from 'vitest';
import { parseId, parseLifeforms, parseRegionCode, parseStatus, parseUseKeys } from './params';

/** The HTTP status a parser rejects with, or null when it accepts. */
function statusOf(parse: () => unknown): number | null {
	try {
		parse();
		return null;
	} catch (thrown) {
		return (thrown as { status?: number }).status ?? -1;
	}
}

describe('route parameter parsing', () => {
	it('accepts a region code in any case and rejects everything else with 400', () => {
		expect.assertions(5);

		expect(parseRegionCode(' ita ')).toBe('ITA');
		expect(statusOf(() => parseRegionCode('%'))).toBe(400);
		expect(statusOf(() => parseRegionCode('ITAL'))).toBe(400);
		expect(statusOf(() => parseRegionCode('I1A'))).toBe(400);
		expect(statusOf(() => parseRegionCode(''))).toBe(400);
	});

	it('treats a missing status as no filter and an unknown one as an error', () => {
		expect.assertions(4);

		expect(parseStatus(null)).toBeNull();
		expect(parseStatus('')).toBeNull();
		expect(parseStatus('Native')).toBe('native');
		expect(statusOf(() => parseStatus('bogus'))).toBe(400);
	});

	it('accepts only whole positive integers as ids', () => {
		expect.assertions(6);

		expect(parseId('14370', 'wcfpId')).toBe(14370);
		expect(statusOf(() => parseId('12abc', 'wcfpId'))).toBe(400);
		expect(statusOf(() => parseId('1e30', 'wcfpId'))).toBe(400);
		expect(statusOf(() => parseId('0', 'wcfpId'))).toBe(400);
		expect(statusOf(() => parseId('-5', 'wcfpId'))).toBe(400);
		expect(statusOf(() => parseId(null, 'wcfpId'))).toBe(400);
	});

	it('rejects a use key that is not a use category, inherited object keys included', () => {
		expect.assertions(4);

		expect(parseUseKeys(['medicines', ' fuels '])).toEqual(['medicines', 'fuels']);
		expect(statusOf(() => parseUseKeys(['typo']))).toBe(400);
		expect(statusOf(() => parseUseKeys(['constructor']))).toBe(400);
		expect(statusOf(() => parseUseKeys(['__proto__']))).toBe(400);
	});

	it('trims life forms and drops empty ones', () => {
		expect.assertions(1);

		expect(parseLifeforms([' tree ', '', 'shrub'])).toEqual(['tree', 'shrub']);
	});
});
