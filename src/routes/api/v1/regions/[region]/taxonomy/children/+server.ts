import { error, json } from '@sveltejs/kit';
import { CACHE_PUBLIC_1H, parseRegionCode, parseStatus } from '$lib/server/params.js';
import { assertRegionExists, getRegionTaxonomyChildren } from '$lib/server/region-taxonomy.js';

export const GET = async ({ params, url }) => {
	const code = parseRegionCode(params.region);
	const status = parseStatus(url.searchParams.get('status'));
	const parentId = url.searchParams.get('parentId')?.trim();

	if (!parentId) {
		error(400, { message: 'parentId is required' });
	}
	await assertRegionExists(code);

	const data = await getRegionTaxonomyChildren(code, parentId, status);
	return json({ data }, { headers: CACHE_PUBLIC_1H });
};
