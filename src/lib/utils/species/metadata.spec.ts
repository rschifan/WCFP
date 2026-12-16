import { describe, expect, it } from 'vitest';
import { buildSpeciesUsesFromFlags } from './metadata';

describe('species metadata helpers', () => {
	it('reconstructs specific use flags in canonical order', () => {
		expect.assertions(1);

		expect(
			buildSpeciesUsesFromFlags({
				total: 2,
				humanFood: true,
				medicines: true
			})
		).toEqual({
			total: 2,
			humanFood: true,
			medicines: true
		});
	});
});
