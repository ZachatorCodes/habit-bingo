import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { expect, it } from 'vitest';

it('migration 0016 hides habits that are already private', async () => {
	// Migrate to 0015, seed, then migrate the rest.
	const dir = mkdtempSync(join(tmpdir(), 'drizzle-0015-'));
	const pg = new PGlite();
	try {
		cpSync('drizzle', dir, { recursive: true });
		const journalPath = join(dir, 'meta', '_journal.json');
		const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
		journal.entries = journal.entries.filter((e: { idx: number }) => e.idx <= 15);
		writeFileSync(journalPath, JSON.stringify(journal));
		await migrate(drizzle(pg), { migrationsFolder: dir });

		const day = { date: '2026-10-20', count: 1, backfilled: false };
		await pg.exec(`
			INSERT INTO "user" (id, name, email) VALUES ('u1', 'u1', 'u1@x.test');
			INSERT INTO habit (id, user_id, icon, name, category, direction, period, count_mode, target, is_private) VALUES
				('h1', 'u1', 'drop', 'Now private', 'health', 'atLeast', 'day', 'times', 1, true),
				('h2', 'u1', 'drop', 'Public', 'health', 'atLeast', 'day', 'times', 1, false);
			INSERT INTO card (id, user_id, month, size, start_date, editable_until, week_starts_on, reward_bingo, reward_sixty, reward_blackout)
				VALUES ('c1', 'u1', '2026-10', 3, '2026-10-01', now(), 'monday', 'a', 'b', 'c');
			INSERT INTO card_square (id, card_id, position, is_center, habit_id, icon, name, category, direction, period, count_mode, target, is_private) VALUES
				('s1', 'c1', 0, false, 'h1', 'drop', 'Now private', 'health', 'atLeast', 'day', 'times', 1, false),
				('s2', 'c1', 1, false, 'h2', 'drop', 'Public', 'health', 'atLeast', 'day', 'times', 1, false),
				('s3', 'c1', 2, false, null, 'drop', 'Deleted', 'health', 'atLeast', 'day', 'times', 1, true);
		`);
		const post = (id: string, type: string, key: string, payload: object) =>
			pg.query(
				`INSERT INTO feed_event (id, user_id, card_id, type, key, payload) VALUES ($1, 'u1', 'c1', $2, $3, $4)`,
				[id, type, key, JSON.stringify(payload)]
			);
		for (const [n, name] of ['Now private', 'Public', 'Deleted'].entries()) {
			const key = `checkin:s${n + 1}:2026-10-20`;
			await post(`f${n + 1}`, 'checkIn', key, { name, icon: 'drop', ...day });
		}
		await post('f4', 'squareComplete', 'square:s1', { name: 'Now private', icon: 'drop' });
		await post('f5', 'bingo', 'tier:bingo', { rules: 2 });

		await migrate(drizzle(pg), { migrationsFolder: 'drizzle' });

		expect((await pg.query(`SELECT id, is_private FROM card_square ORDER BY id`)).rows).toEqual([
			{ id: 's1', is_private: true },
			{ id: 's2', is_private: false },
			{ id: 's3', is_private: true }
		]);
		expect((await pg.query(`SELECT id, payload FROM feed_event ORDER BY id`)).rows).toEqual([
			{ id: 'f1', payload: { private: true, ...day } },
			{ id: 'f2', payload: { name: 'Public', icon: 'drop', ...day } },
			{ id: 'f3', payload: { private: true, ...day } },
			{ id: 'f4', payload: { private: true } },
			{ id: 'f5', payload: { rules: 2 } }
		]);
	} finally {
		await pg.close();
		rmSync(dir, { recursive: true, force: true });
	}
});
