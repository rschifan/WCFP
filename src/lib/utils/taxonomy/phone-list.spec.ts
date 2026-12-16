import { describe, expect, it } from 'vitest';
import type { TaxonomyNodeNormalized, TaxonomyTreeIndex } from '$lib/types/taxonomy';
import { describeSpecies, rankMatches, sortLevel } from './phone-list';

function node(
	rank: TaxonomyNodeNormalized['rank'],
	name: string,
	extra: Partial<TaxonomyNodeNormalized> = {}
): TaxonomyNodeNormalized {
	return {
		id: `${rank}/${name}`,
		name,
		nameLower: name.toLowerCase(),
		rank,
		count: 1,
		childCount: 0,
		childrenIds: [],
		childrenLoaded: true,
		parentId: null,
		depth: 0,
		...extra
	};
}

const index = (nodes: TaxonomyNodeNormalized[]): TaxonomyTreeIndex => ({
	rootId: 'root',
	nodesById: new Map(nodes.map((n) => [n.id, n]))
});
const names = (nodes: TaxonomyNodeNormalized[]) => nodes.map((n) => n.name);

describe('phone taxonomy list', () => {
	it('ranks name starts, then names containing the text, then authors, without the groups above', () => {
		expect.assertions(1);
		const tree = index([
			node('order', 'Lamiales'),
			node('species', 'Acacia tenuis', { authors: 'Oleander' }),
			node('species', 'Elaeis oleifera'),
			node('species', 'Olea europaea'),
			node('genus', 'Olea'),
			node('family', 'Oleaceae')
		]);
		expect(names(rankMatches(tree, ' Olea ', false))).toEqual([
			'Oleaceae',
			'Olea',
			'Olea europaea',
			'Acacia tenuis'
		]);
	});

	it('lists only species under a trait filter, including those matched by their family', () => {
		expect.assertions(2);
		const tree = index([node('family', 'Oleaceae'), node('species', 'Jasminum sambac')]);
		expect(names(rankMatches(tree, '', true))).toEqual(['Jasminum sambac']);
		expect(names(rankMatches(tree, 'oleaceae', true))).toEqual(['Jasminum sambac']);
	});

	it('orders groups by size and species by name', () => {
		expect.assertions(2);
		expect(
			names(sortLevel([node('genus', 'Aa', { count: 2 }), node('genus', 'Bb', { count: 9 })]))
		).toEqual(['Bb', 'Aa']);
		expect(names(sortLevel([node('species', 'B b'), node('species', 'A a')]))).toEqual([
			'A a',
			'B b'
		]);
	});

	it('summarises a species in one line', () => {
		expect.assertions(2);
		expect(
			describeSpecies(
				node('species', 'A a', {
					distributionAreaCount: 1,
					traits: {
						occurrenceStatus: 'introduced',
						lifeforms: ['tree'],
						uses: ['humanFood', 'fuels', 'medicines']
					}
				})
			)
		).toBe('introduced · 1 area · tree · 2 other uses');
		expect(describeSpecies(node('species', 'A a'))).toBe('no recorded areas');
	});
});
