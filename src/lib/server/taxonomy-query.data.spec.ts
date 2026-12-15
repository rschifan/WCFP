import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { borrowConnection, releaseConnection } from './database';
import { getDistributionForRank } from './queries';
import {
	assertRegionExists,
	getRegionTaxonomyChildren,
	queryRegionTaxonomy
} from './region-taxonomy';
import {
	getTaxonomyBootstrap,
	getTaxonomyChildren,
	getTaxonomyFamilies,
	queryTaxonomy
} from './taxonomy-bootstrap';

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

describe.runIf(HAS_RUNTIME_DATA)('taxonomy node scoping', () => {
	it('maps a tree node by its own descendants, not by everything sharing its name', async () => {
		expect.assertions(2);

		// The workbook files one taxon (Hordeum nutans, with no distribution records) under an
		// Amaryllidaceae in Poales; the family proper is in Asparagales. By name alone both nodes
		// would map the same 400-odd taxa.
		const conn = borrowConnection();
		try {
			const proper = await getDistributionForRank(
				conn,
				'family',
				'Amaryllidaceae',
				undefined,
				'root/Plantae/Tracheophyta/Liliopsida/Asparagales/Amaryllidaceae'
			);
			const stray = await getDistributionForRank(
				conn,
				'family',
				'Amaryllidaceae',
				undefined,
				'root/Plantae/Tracheophyta/Liliopsida/Poales/Amaryllidaceae'
			);

			expect(stray).toEqual([]);
			expect(proper.length).toBeGreaterThan(100);
		} finally {
			releaseConnection(conn);
		}
	});

	it('keeps genus counts within their family when a status scopes the search', async () => {
		expect.assertions(2);

		const { nodes } = await queryRegionTaxonomy('ITA', { q: 'a', occurrenceStatus: 'introduced' });
		const byId = new Map(nodes.map((node) => [node.id, node]));
		const genera = nodes.filter((node) => node.rank === 'genus');

		expect(genera.length).toBeGreaterThan(0);
		expect(
			genera.filter((genus) => genus.count > (byId.get(genus.parentId ?? '')?.count ?? 0))
		).toEqual([]);
	});

	it('answers 404 for a well-formed code that is not a region', async () => {
		expect.assertions(2);

		await expect(assertRegionExists('ITA')).resolves.toBeUndefined();
		await expect(assertRegionExists('ZZZ')).rejects.toMatchObject({ status: 404 });
	});
});

describe.runIf(HAS_RUNTIME_DATA)('taxonomy lists for phones', () => {
	it('lists every family, largest first', async () => {
		expect.assertions(2);

		const { nodes } = await getTaxonomyFamilies();

		expect(nodes.length).toBeGreaterThan(400);
		expect(nodes.every((node, i) => i === 0 || node.count <= nodes[i - 1].count)).toBe(true);
	});

	it('names the species of a genus that holds exactly one, and no other', async () => {
		expect.assertions(6);

		const fabaceae = (await getTaxonomyFamilies()).nodes.find((node) => node.name === 'Fabaceae');
		const lists = [
			(await getTaxonomyChildren(fabaceae!.id)).nodes,
			(await getRegionTaxonomyChildren('ITA', 'region-root/family/Fabaceae')).nodes,
			(await getRegionTaxonomyChildren('ITA', 'region-root/family/Fabaceae', 'native')).nodes
		];

		for (const genera of lists) {
			expect(genera.length).toBeGreaterThan(5);
			expect(genera.filter((genus) => Boolean(genus.onlySpecies) !== (genus.count === 1))).toEqual(
				[]
			);
		}
	});

	it('offers life forms most common first', async () => {
		expect.assertions(1);

		expect((await getTaxonomyBootstrap()).availableLifeforms.slice(0, 2)).toEqual([
			'tree',
			'shrub or tree'
		]);
	});

	it('cuts a broad search inside a region the same way', async () => {
		expect.assertions(2);

		const payload = await queryRegionTaxonomy('CHC', { q: 'ro' });

		expect(payload.truncated).toBe(true);
		expect(payload.nodes.filter((node) => node.name.startsWith('Rosa ')).length).toBeGreaterThan(5);
	});

	it('cuts a broad search at its weakest matches, not at names that start with the text', async () => {
		expect.assertions(2);

		const payload = await queryTaxonomy({ q: 'ol' });

		expect(payload.truncated).toBe(true);
		expect(payload.nodes.map((node) => node.name)).toContain('Olea europaea');
	});
});
