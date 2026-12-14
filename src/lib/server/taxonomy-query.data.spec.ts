import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { queryRegionTaxonomy } from './region-taxonomy';
import { queryTaxonomy } from './taxonomy-bootstrap';

/**
 * A query that matches more than the server will return must say so. It once returned the first
 * 500 species alphabetically with nothing to mark the cut, so a filter on a common use showed a
 * tree that simply ended at the letter B.
 */
const HAS_RUNTIME_DATA = existsSync(path.resolve(process.cwd(), 'data/wcfp.duckdb'));

const ids = (payload: { nodes: { id: string }[] }) => payload.nodes.map((node) => node.id);

describe.runIf(HAS_RUNTIME_DATA)('taxonomy query truncation', () => {
	it('flags a global trait query that matches more than it returns', async () => {
		expect.assertions(2);

		const payload = await queryTaxonomy({ uses: ['medicines'] });

		expect(payload.truncated).toBe(true);
		expect(payload.totalMatches).toBeGreaterThan(3000);
	});

	it('does not flag a narrow global query', async () => {
		expect.assertions(2);

		const payload = await queryTaxonomy({ q: 'abelmoschus' });

		expect(payload.truncated).toBe(false);
		expect(payload.totalMatches).toBeGreaterThan(0);
	});

	it('returns the same nodes for the same broad search', async () => {
		expect.assertions(2);

		const first = await queryTaxonomy({ q: 'a' });
		const second = await queryTaxonomy({ q: 'a' });

		expect(first.truncated).toBe(true);
		expect(ids(second)).toEqual(ids(first));
	});

	it('treats LIKE wildcards in the search text as literal characters', async () => {
		expect.assertions(2);

		expect((await queryTaxonomy({ q: '_' })).nodes).toEqual([]);
		expect((await queryRegionTaxonomy('ITA', { q: '%' })).nodes).toEqual([]);
	});

	it('flags a regional trait query that matches more than it returns', async () => {
		expect.assertions(2);

		// China South-Central has 605 food-plant trees.
		const payload = await queryRegionTaxonomy('CHC', { lifeforms: ['tree'] });

		expect(payload.truncated).toBe(true);
		expect(payload.totalMatches).toBeGreaterThan(500);
	});

	it('does not flag a narrow regional search', async () => {
		expect.assertions(1);

		expect((await queryRegionTaxonomy('ITA', { q: 'vitis vinifera' })).truncated).toBe(false);
	});
});
