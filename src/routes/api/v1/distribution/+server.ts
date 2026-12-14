import { json, error } from '@sveltejs/kit';
import { borrowConnection, releaseConnection } from '$lib/server/database.js';
import { CACHE_PUBLIC_1H, parseId } from '$lib/server/params.js';
import { DISTRIBUTION_RANKS, getDistributionForRank } from '$lib/server/queries.js';
import type { Connection } from 'duckdb';

export const GET = async ({ url }) => {
	const rank = url.searchParams.get('rank')?.trim().toLowerCase() ?? '';
	if (rank !== 'species' && !DISTRIBUTION_RANKS.includes(rank)) {
		error(400, { message: `rank must be one of: species, ${DISTRIBUTION_RANKS.join(', ')}` });
	}

	const name = url.searchParams.get('name')?.trim() ?? '';
	const nodeId = url.searchParams.get('node')?.trim() || undefined;
	const wcfpId =
		rank === 'species' ? parseId(url.searchParams.get('wcfp_id'), 'wcfp_id') : undefined;

	if (rank !== 'species' && !name) {
		error(400, { message: 'name is required for non-species ranks' });
	}

	let conn: Connection | undefined;
	try {
		conn = borrowConnection();
		const data = await getDistributionForRank(conn, rank, name, wcfpId, nodeId);
		return json({ data }, { headers: CACHE_PUBLIC_1H });
	} finally {
		if (conn) releaseConnection(conn);
	}
};
