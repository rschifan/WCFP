import { existsSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const REAL_DB = path.resolve(process.cwd(), 'data/wcfp.duckdb');

describe.runIf(existsSync(REAL_DB))('opening the database', () => {
	const dir = mkdtempSync(path.join(tmpdir(), 'wcfp-db-'));
	const originalPath = process.env.DATABASE_PATH;

	afterEach(() => {
		if (originalPath === undefined) delete process.env.DATABASE_PATH;
		else process.env.DATABASE_PATH = originalPath;
		rmSync(dir, { recursive: true, force: true });
		vi.resetModules();
	});

	it('names the fix while the file is missing, and opens it once it exists', async () => {
		expect.assertions(3);

		// A missing file used to be opened anyway and cached: every request then failed with a
		// bare connection error until the process was restarted, even after the file appeared.
		const dbPath = path.join(dir, 'wcfp.duckdb');
		process.env.DATABASE_PATH = dbPath;
		vi.resetModules();
		const db = await import('./database');

		expect(() => db.borrowConnection()).toThrow(/pnpm build:db/);
		expect(() => db.borrowConnection()).toThrow(/pnpm build:db/);

		symlinkSync(REAL_DB, dbPath);
		const conn = db.borrowConnection();
		try {
			expect(await db.query(conn, 'SELECT COUNT(*) > 0 AS ok FROM species')).toEqual([
				{ ok: true }
			]);
		} finally {
			db.releaseConnection(conn);
			await db.resetDatabase();
		}
	});
});
