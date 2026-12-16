import { error, json } from '@sveltejs/kit';
import { borrowConnection, releaseConnection } from '$lib/server/database.js';
import { CACHE_PUBLIC_1H, parseStatus } from '$lib/server/params.js';
import { getRegionCountsByStatus, OCCURRENCE_STATUSES } from '$lib/server/queries.js';
import type { Connection } from 'duckdb';

export const GET = async ({ url }: { url: URL }) => {
	const status = parseStatus(url.searchParams.get('status'));
	if (!status) {
		error(400, { message: `status must be one of: ${OCCURRENCE_STATUSES.join(', ')}` });
	}

	let conn: Connection | undefined;
	try {
		conn = borrowConnection();
		const data = await getRegionCountsByStatus(conn, status);
		return json({ status, data }, { headers: CACHE_PUBLIC_1H });
	} finally {
		if (conn) releaseConnection(conn);
	}
};
