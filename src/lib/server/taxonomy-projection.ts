/**
 * Shaping a flat list of taxonomy nodes for the browser. Shared by the global tree and the
 * per-region tree, which differ only in where their rows come from.
 */

interface ProjectedNode {
	id: string;
	parentId: string | null;
	childCount: number;
}

function parentsPresent(nodes: readonly ProjectedNode[]): {
	ids: Set<string>;
	parents: Set<string>;
} {
	const ids = new Set(nodes.map((node) => node.id));
	const parents = new Set<string>();
	for (const node of nodes) {
		if (node.parentId && ids.has(node.parentId)) parents.add(node.parentId);
	}
	return { ids, parents };
}

/** A node's children count as loaded when it has none, or when at least one is in the list. */
export function finalizeProjectedNodes<T extends ProjectedNode>(
	nodes: readonly T[],
	options: { forceLoaded?: boolean } = {}
): (T & { childrenLoaded: boolean })[] {
	const { parents } = parentsPresent(nodes);
	return nodes.map((node) => ({
		...node,
		childrenLoaded: options.forceLoaded === true || node.childCount === 0 || parents.has(node.id)
	}));
}

/** Every node with a child in the list is open; the root only when the tree starts at it. */
export function buildExpandedIds(
	nodes: readonly ProjectedNode[],
	startFromId: string,
	rootId: string
): string[] {
	const { ids, parents } = parentsPresent(nodes);
	if (!ids.has(startFromId)) return [];
	return [...parents].filter((id) => id !== rootId || startFromId === rootId);
}
