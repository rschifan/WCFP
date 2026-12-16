import type { Connection } from 'duckdb';
import { borrowConnection, releaseConnection } from './database.js';
import { getChecklistSummary, type ChecklistSummary } from './queries.js';

let cached: Promise<ChecklistSummary> | undefined;

/**
 * The headline figures the landing and About pages quote. Computed once per process: the database
 * is opened read-only and only changes with a restart. A failure is not remembered.
 */
export function loadChecklistSummary(): Promise<ChecklistSummary> {
	cached ??= (async () => {
		let conn: Connection | undefined;
		try {
			conn = borrowConnection();
			return await getChecklistSummary(conn);
		} finally {
			if (conn) releaseConnection(conn);
		}
	})();
	cached.catch(() => (cached = undefined));
	return cached;
}
