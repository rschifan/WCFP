/**
 * The landing hero quotes the headline figures. They come from the same query the About page uses,
 * so the two pages cannot disagree with each other or with the database.
 */

import { loadChecklistSummary } from '$lib/server/checklist-summary.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ summary: await loadChecklistSummary() });
