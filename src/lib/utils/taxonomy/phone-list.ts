import { ADDITIONAL_USE_CATEGORIES } from '$lib/constants/portal-help';
import type { TaxonomyNodeNormalized, TaxonomyTreeIndex } from '$lib/types/taxonomy';
import { formatCount } from '$lib/utils/format';

const RANK_ORDER: Partial<Record<TaxonomyNodeNormalized['rank'], number>> = {
	family: 0,
	genus: 1,
	species: 3
};
/** Orders, classes and phyla: after the groups readers look for, before a long run of species. */
const HIGHER_RANK = 2;

/** Groups largest first, species by name. */
export function sortLevel(nodes: readonly TaxonomyNodeNormalized[]): TaxonomyNodeNormalized[] {
	return [...nodes].sort(
		(a, b) =>
			(a.rank === 'species' && b.rank === 'species' ? 0 : b.count - a.count) ||
			a.name.localeCompare(b.name)
	);
}

/**
 * The taxa a search matched, as one list: names that start with the text, then names that
 * contain it, then author matches. The server answers with a tree, so the groups above each match
 * come along and are dropped here. Trait filters match species only.
 */
export function rankMatches(
	index: TaxonomyTreeIndex,
	searchText: string,
	speciesOnly: boolean
): TaxonomyNodeNormalized[] {
	const text = searchText.trim().toLowerCase();
	const matches: { node: TaxonomyNodeNormalized; score: number }[] = [];

	for (const node of index.nodesById.values()) {
		if (node.rank === 'root' || (speciesOnly && node.rank !== 'species')) continue;
		const at = text ? node.nameLower.indexOf(text) : 0;
		const inAuthors = Boolean(node.authors?.toLowerCase().includes(text));
		// With filters on, the text may have matched a group above the species.
		if (at < 0 && !inAuthors && !speciesOnly) continue;
		matches.push({ node, score: at === 0 ? 0 : at > 0 ? 1 : inAuthors ? 2 : 3 });
	}

	return matches
		.sort(
			(a, b) =>
				a.score - b.score ||
				(RANK_ORDER[a.node.rank] ?? HIGHER_RANK) - (RANK_ORDER[b.node.rank] ?? HIGHER_RANK) ||
				a.node.name.localeCompare(b.node.name)
		)
		.map(({ node }) => node);
}

/** The second line of a species row: status in the region, areas, life form, other uses. */
export function describeSpecies(node: TaxonomyNodeNormalized): string {
	const areas = node.distributionAreaCount ?? 0;
	// Human food is left out: every taxon in the checklist has it.
	const otherUses = ADDITIONAL_USE_CATEGORIES.filter((use) =>
		node.traits?.uses.includes(use.key)
	).length;

	return [
		node.traits?.occurrenceStatus,
		areas > 0 ? `${formatCount(areas)} ${areas === 1 ? 'area' : 'areas'}` : 'no recorded areas',
		...(node.traits?.lifeforms ?? []),
		otherUses > 0 ? `${otherUses} other ${otherUses === 1 ? 'use' : 'uses'}` : null
	]
		.filter(Boolean)
		.join(' · ');
}
