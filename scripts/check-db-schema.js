#!/usr/bin/env node

/**
 * Assert that a DuckDB file carries the columns this release queries.
 *
 * A release whose SQL names a column the database lacks does not fail at deploy time. It fails on
 * the first request that runs that query, as a 500 on a page nobody thought to reload — which is
 * exactly what would have happened the first time the About page asked for `species.cultivated`
 * against a database built before that column existed.
 *
 * Uses the `duckdb` npm package rather than the CLI, because the package is already a runtime
 * dependency of the app and is therefore present wherever a release has been installed. The CLI is
 * not installed on the deployment host and would be one more thing to provision and keep current.
 *
 * Usage:  node scripts/check-db-schema.js [path/to/wcfp.duckdb]
 * Exits non-zero, naming the first missing column, if the schema does not satisfy the release.
 */

import { createRequire } from 'module';
import path from 'path';

const require = createRequire(import.meta.url);

/**
 * Every table and column the server's SQL names (src/lib/server/queries.ts). Extend it in the same
 * commit that makes a query depend on something new: a column added here is a column the deployed
 * database must have before the release goes live.
 */
const REQUIRED = {
	species: [
		'wcfp_id',
		'taxon_name',
		'authors',
		'family',
		'genus',
		'kingdom',
		'phylum',
		'class',
		'order',
		'lifeform',
		'cwr',
		'cultivated',
		'use_human_food',
		'use_animal_food',
		'use_environmental',
		'use_fuels',
		'use_gene_sources',
		'use_invertebrate_food',
		'use_materials',
		'use_medicines',
		'use_poisons',
		'use_social_uses',
		'source_link',
		'references_all',
		'uses_total'
	],
	regions: ['code', 'area', 'flora_richness', 'pct_of_flora', 'geom'],
	distribution: ['code', 'wcfp_id', 'occurrence_status'],
	region_stats: ['code', 'total_species', 'family_count'],
	region_family_taxonomy: ['code', 'family', 'species_count', 'genus_count'],
	region_genus_taxonomy: ['code', 'family', 'genus', 'species_count'],
	taxonomy_nodes: [
		'node_id',
		'parent_id',
		'path',
		'rank',
		'depth',
		'name',
		'name_lower',
		'sort_key',
		'count',
		'child_count',
		'wcfp_id',
		'authors',
		'has_distribution',
		'distribution_area_count',
		'has_cwr',
		'lifeforms_json',
		'use_mask'
	],
	taxonomy_closure: ['ancestor_id', 'descendant_id']
};

const dbPath = path.resolve(process.argv[2] ?? 'data/wcfp.duckdb');

const duckdb = require('duckdb');
const db = new duckdb.Database(dbPath, { access_mode: 'READ_ONLY' });
const conn = db.connect();

const all = (sql) =>
	new Promise((resolve, reject) =>
		conn.all(sql, (err, rows) => (err ? reject(err) : resolve(rows)))
	);

const missing = [];

for (const [table, columns] of Object.entries(REQUIRED)) {
	let present;
	try {
		const rows = await all(
			`SELECT column_name FROM information_schema.columns WHERE table_name = '${table}'`
		);
		present = new Set(rows.map((row) => row.column_name));
	} catch (error) {
		missing.push(`${table} (table unreadable: ${error.message})`);
		continue;
	}

	if (present.size === 0) {
		missing.push(`${table} (table absent)`);
		continue;
	}

	for (const column of columns) {
		if (!present.has(column)) missing.push(`${table}.${column}`);
	}
}

conn.close();

if (missing.length > 0) {
	console.error(`Schema check FAILED for ${dbPath}`);
	for (const item of missing) console.error(`  missing: ${item}`);
	console.error('\nRebuild the database (pnpm refresh:data) and ship it before this release.');
	process.exit(1);
}

console.log(`Schema check passed: ${dbPath} satisfies this release.`);
