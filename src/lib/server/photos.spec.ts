import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import { PHOTO_MAX_BYTES } from '#lib/game/photo.ts';
import { deleteAccount } from '#lib/server/auth/accounts.ts';
import type { Db } from '#lib/server/db/client.ts';
import { user, userPhoto } from '#lib/server/db/schema.ts';
import { createTestDb } from '#lib/server/db/test-db.ts';
import {
	createGroup,
	getMembership,
	joinGroup,
	leaveGroup,
	removeMember
} from '#lib/server/groups.ts';
import { loadPhoto, photoUrl, photoVersion, removePhoto, savePhoto } from './photos.ts';

let db: Db;
const now = new Date('2026-12-30T12:00:00Z');
const REFUSED = {
	ok: false,
	field: 'photo',
	message: "That photo couldn't be used. Try another one."
};

const jpeg = async (background = 'tomato', width = 256) =>
	new Uint8Array(
		await sharp({ create: { width, height: 256, channels: 3, background } })
			.jpeg()
			.toBuffer()
	);
const padded = (bytes: Uint8Array, length: number) => {
	const out = new Uint8Array(length);
	out.set(bytes);
	return out;
};

async function makeUser(id: string): Promise<string> {
	await db
		.insert(user)
		.values({ id, name: id, email: `${id}@users.invalid`, username: id, displayUsername: id });
	return id;
}

const rows = (userId: string) => db.select().from(userPhoto).where(eq(userPhoto.userId, userId));

beforeEach(async () => {
	db = await createTestDb();
	for (const id of ['ana', 'ben', 'cat']) await makeUser(id);
});

describe('savePhoto and removePhoto', () => {
	it('keep one photo and give it a new version each time', async () => {
		expect(await photoVersion(db, 'ana')).toBeNull();
		expect(await savePhoto(db, 'ana', await jpeg())).toEqual({ ok: true });
		const first = await photoVersion(db, 'ana');
		expect(await savePhoto(db, 'ana', await jpeg('navy'))).toEqual({ ok: true });
		const second = await photoVersion(db, 'ana');
		expect(second).not.toBe(first);
		expect(await rows('ana')).toHaveLength(1);
		// The old address stops working, and the new one has the new picture.
		expect(await loadPhoto(db, 'ana', 'ana', first!)).toBeNull();
		expect(Array.from((await loadPhoto(db, 'ana', 'ana', second!))!)).toEqual(
			Array.from(await jpeg('navy'))
		);
		await removePhoto(db, 'ana');
		expect(await photoVersion(db, 'ana')).toBeNull();
	});

	it('refuse anything but a 256 by 256 JPEG of at most 100 KB, keeping the earlier photo', async () => {
		const good = await jpeg();
		await savePhoto(db, 'ana', good);
		const version = await photoVersion(db, 'ana');
		const png = await sharp(good).png().toBuffer();
		for (const bytes of [png, await jpeg('navy', 255), padded(good, PHOTO_MAX_BYTES + 1)])
			expect(await savePhoto(db, 'ana', bytes)).toEqual(REFUSED);
		expect(await photoVersion(db, 'ana')).toBe(version);
		expect(await savePhoto(db, 'ana', padded(good, PHOTO_MAX_BYTES))).toEqual({ ok: true });
	});

	it('two saves at once keep one photo', async () => {
		const [a, b] = [await jpeg(), await jpeg('navy')];
		expect(await Promise.all([savePhoto(db, 'ana', a), savePhoto(db, 'ana', b)])).toEqual([
			{ ok: true },
			{ ok: true }
		]);
		expect(await rows('ana')).toHaveLength(1);
	});

	it('deleting the account deletes the photo', async () => {
		await savePhoto(db, 'ana', await jpeg());
		await deleteAccount(db, 'ana', now);
		expect(await rows('ana')).toHaveLength(0);
	});
});

describe('loadPhoto', () => {
	it('shows a photo to its owner and to people in a shared group only', async () => {
		const made = await createGroup(db, 'ana', { name: 'Crew', icon: 'rocket' }, now);
		if (!made.ok) throw new Error(made.message);
		const code = (await getMembership(db, 'ana', made.groupId, now))!.inviteCode;
		await savePhoto(db, 'ben', await jpeg());
		const version = (await photoVersion(db, 'ben'))!;
		const sees = async (viewer: string) => (await loadPhoto(db, viewer, 'ben', version)) !== null;

		expect(await sees('ben')).toBe(true);
		expect(await sees('ana')).toBe(false);
		await joinGroup(db, 'ben', code, now);
		expect(await sees('ana')).toBe(true);
		expect(await sees('cat')).toBe(false);
		await leaveGroup(db, 'ben', made.groupId, now);
		expect(await sees('ana')).toBe(false);
		await joinGroup(db, 'ben', code, now);
		expect(await sees('ana')).toBe(true);
		await removeMember(db, 'ana', made.groupId, 'ben', now);
		expect(await sees('ana')).toBe(false);
		expect(await sees('ben')).toBe(true);
	});
});

it('photoUrl is the address of one version, or null without a photo', () => {
	expect(photoUrl('ana', 'v1')).toBe('/photos/ana/v1');
	expect(photoUrl('ana', null)).toBeNull();
});
