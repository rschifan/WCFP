/**
 * The About page states the size and shape of the checklist, so it reads those figures from the
 * database rather than carrying them as literals that go stale the next time the data is corrected.
 */

import { loadChecklistSummary } from '$lib/server/checklist-summary.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ summary: await loadChecklistSummary() });
