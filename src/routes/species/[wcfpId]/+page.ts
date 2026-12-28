import { error } from '@sveltejs/kit';
import { base } from '$lib/utils/base';
import {
	buildTaxonDistribution,
	speciesDistributionUrl,
	type DistributionApiRow,
	type TaxonDistribution
} from '$lib/services/spatial-distribution/load-distribution';
import type { Species } from '$lib/types/species';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, url, fetch }) => {
	// The whole segment, not its leading digits: /species/12abc is not species 12.
	if (!/^[1-9]\d{0,14}$/.test(params.wcfpId)) {
		error(404, `No species at /species/${params.wcfpId}.`);
	}
	const wcfpId = Number(params.wcfpId);

	// Both requests are independent, and the map is as much the point as the record.
	const [speciesResponse, distributionResponse] = await Promise.all([
		fetch(`${base}/api/v1/species/${wcfpId}`),
		fetch(speciesDistributionUrl(wcfpId))
	]);

	if (speciesResponse.status === 404) {
		error(404, `No species with WCFP ID ${wcfpId}.`);
	}
	if (!speciesResponse.ok) {
		error(speciesResponse.status, 'Could not load this species.');
	}

	const speciesBody = (await speciesResponse.json()) as { data: Species };

	// A missing distribution is a thinner page, not a broken one.
	let distribution: TaxonDistribution = { distributionData: new Map(), areaCount: 0 };
	if (distributionResponse.ok) {
		const body = (await distributionResponse.json()) as { data: DistributionApiRow[] };
		distribution = buildTaxonDistribution(body.data ?? [], true);
	}

	return {
		species: speciesBody.data,
		distribution,
		view: url.searchParams.get('view') === 'distribution' ? 'distribution' : 'overview'
	} as const;
};
