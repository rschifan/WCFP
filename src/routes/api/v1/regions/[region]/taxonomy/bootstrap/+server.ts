import { json } from '@sveltejs/kit';
import { CACHE_PUBLIC_1H, parseRegionCode, parseStatus } from '$lib/server/params.js';
import { assertRegionExists, getRegionTaxonomyBootstrap } from '$lib/server/region-taxonomy.js';

export const GET = async ({ params, url }) => {
	const code = parseRegionCode(params.region);
	const status = parseStatus(url.searchParams.get('status'));
	await assertRegionExists(code);

	const data = await getRegionTaxonomyBootstrap(code, status);
	return json({ data }, { headers: CACHE_PUBLIC_1H });
};
