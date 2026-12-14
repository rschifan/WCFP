import { json, error } from '@sveltejs/kit';
import { borrowConnection, releaseConnection } from '$lib/server/database.js';
import { CACHE_PUBLIC_1H, parseId } from '$lib/server/params.js';
import { getSpeciesById } from '$lib/server/queries.js';
import type { Connection } from 'duckdb';

export const GET = async ({ params }) => {
	const wcfpId = parseId(params.wcfpId, 'wcfpId');

	let conn: Connection | undefined;
	try {
		conn = borrowConnection();
		const species = await getSpeciesById(conn, wcfpId);
		if (!species) {
			error(404, { message: `Species ${wcfpId} not found` });
		}
		return json({ data: species }, { headers: CACHE_PUBLIC_1H });
	} finally {
		if (conn) releaseConnection(conn);
	}
};
