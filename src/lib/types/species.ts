/**
 * Core type definitions for species data
 */

/**
 * Use categories for a species (from WCFP columns D-M)
 */
export interface SpeciesUses {
	humanFood?: boolean;
	animalFood?: boolean;
	environmentalUses?: boolean;
	fuels?: boolean;
	geneSources?: boolean;
	invertebrateFood?: boolean;
	materials?: boolean;
	medicines?: boolean;
	poisons?: boolean;
	socialUses?: boolean;
	total: number;
}

/**
 * Represents a single plant species
 */
export interface Species {
	/** Occurrence status in the region being viewed. Region-scoped results only. */
	occurrenceStatus?: 'native' | 'introduced' | 'extinct' | 'doubtful';
	wcfpId: number;
	name: string;
	authors: string;
	family: string;
	genus?: string;
	/**
	 * Ranks above family. Selected only by the single-species endpoint, since list rows never
	 * render a lineage and four extra columns per row would be paid for nothing.
	 */
	kingdom?: string;
	phylum?: string;
	class?: string;
	order?: string;
	lifeform?: string;
	cwr?: boolean;
	uses?: SpeciesUses;
	sourceLink?: string;
	referencesAll?: string[];
}

/**
 * Aggregated statistics for a region
 */
export interface RegionStats {
	totalSpecies: number;
	familyCount: number;
	topFamilies: Array<{ family: string; count: number }>;
}

/**
 * Keys for species use categories (excluding 'total')
 */
export type SpeciesUseKey = Exclude<keyof SpeciesUses, 'total'>;
