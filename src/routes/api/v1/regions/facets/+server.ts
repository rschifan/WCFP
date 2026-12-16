import { json } from '@sveltejs/kit';
import { borrowConnection, releaseConnection } from '$lib/server/database.js';
import { CACHE_PUBLIC_1H, parseRegionCode } from '$lib/server/params.js';
import { getStatusFacets } from '$lib/server/queries.js';
import { assertRegionExists } from '$lib/server/region-taxonomy.js';
import type { Connection } from 'duckdb';

export const GET = async ({ url }: { url: URL }) => {
	const raw = url.searchParams.get('region')?.trim() ?? '';
	const region = raw ? parseRegionCode(raw) : null;
	if (region) await assertRegionExists(region);

	let conn: Connection | undefined;
	try {
		conn = borrowConnection();
		const data = await getStatusFacets(conn, region);
		return json({ region, data }, { headers: CACHE_PUBLIC_1H });
	} finally {
		if (conn) releaseConnection(conn);
	}
};
