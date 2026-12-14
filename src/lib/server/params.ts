/**
 * Parsing of route parameters, in one place so every endpoint rejects the same input the same
 * way: a malformed value is a 400, never a silently ignored filter and never a SQL error.
 */
import { error } from '@sveltejs/kit';
import { SPECIES_USE_ORDER } from '$lib/constants/portal-help';
import type { SpeciesUseKey } from '$lib/types/species';
import { OCCURRENCE_STATUSES, type OccurrenceStatus } from './queries.js';

/** Sent with every response whose content only changes when the database is rebuilt. */
export const CACHE_PUBLIC_1H = {
	'cache-control': 'public, max-age=3600, stale-while-revalidate=86400'
} as const;

/** A TDWG Level-3 code. `raw` is already URL-decoded by the router. */
export function parseRegionCode(raw: string): string {
	const code = raw.trim().toUpperCase();
	if (!/^[A-Z]{3}$/.test(code)) {
		error(400, { message: 'Region must be a three-letter TDWG Level-3 code' });
	}
	return code;
}

/** Null when no status was given. */
export function parseStatus(raw: string | null): OccurrenceStatus | null {
	const status = (raw ?? '').trim().toLowerCase();
	if (!status) return null;
	if (!(OCCURRENCE_STATUSES as readonly string[]).includes(status)) {
		error(400, { message: `status must be one of: ${OCCURRENCE_STATUSES.join(', ')}` });
	}
	return status as OccurrenceStatus;
}

export function parseId(raw: string | null, name: string): number {
	const id = /^\d+$/.test(raw ?? '') ? Number(raw) : 0;
	if (!Number.isSafeInteger(id) || id < 1) {
		error(400, { message: `${name} must be a positive integer` });
	}
	return id;
}

export function parseUseKeys(raw: string[]): SpeciesUseKey[] {
	const keys = raw.map((value) => value.trim()).filter(Boolean);
	const known: readonly string[] = SPECIES_USE_ORDER;
	const unknown = keys.find((key) => !known.includes(key));
	if (unknown !== undefined) {
		error(400, { message: `use must be one of: ${SPECIES_USE_ORDER.join(', ')}` });
	}
	return keys as SpeciesUseKey[];
}

export function parseLifeforms(raw: string[]): string[] {
	return raw.map((value) => value.trim()).filter(Boolean);
}
