import { and, eq, exists, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { PHOTO_MAX_BYTES, PHOTO_SIZE } from '#lib/game/photo.ts';
import type { Result } from '#lib/server/auth/accounts.ts';
import type { Db } from '#lib/server/db/client.ts';
import { groupMember, userPhoto } from '#lib/server/db/schema.ts';
import { jpegSize } from './jpeg.ts';

/** Why a photo was refused. The framing screen always sends one that fits, so this is rare. */
export const PHOTO_REFUSED = {
	ok: false,
	field: 'photo',
	message: "That photo couldn't be used. Try another one."
} as const;

/** Where a person's photo is served; a new version is a new address, so changes show at once. */
export const photoUrl = (userId: string, version: string | null): string | null =>
	version && `/photos/${userId}/${version}`;

export async function photoVersion(db: Db, userId: string): Promise<string | null> {
	const [row] = await db
		.select({ version: userPhoto.version })
		.from(userPhoto)
		.where(eq(userPhoto.userId, userId));
	return row?.version ?? null;
}

/** Replaces the person's photo. The browser made the file, so nothing about it is trusted. */
export async function savePhoto(db: Db, userId: string, bytes: Uint8Array): Promise<Result> {
	if (bytes.length > PHOTO_MAX_BYTES) return PHOTO_REFUSED;
	const size = jpegSize(bytes);
	if (size?.width !== PHOTO_SIZE || size.height !== PHOTO_SIZE) return PHOTO_REFUSED;
	const photo = { data: bytes, version: crypto.randomUUID(), updatedAt: new Date() };
	await db
		.insert(userPhoto)
		.values({ userId, ...photo })
		.onConflictDoUpdate({ target: userPhoto.userId, set: photo });
	return { ok: true };
}

export async function removePhoto(db: Db, userId: string): Promise<void> {
	await db.delete(userPhoto).where(eq(userPhoto.userId, userId));
}

/** The photo, when the viewer is its owner or shares a group with them right now. */
export async function loadPhoto(
	db: Db,
	viewerId: string,
	ownerId: string,
	version: string
): Promise<Uint8Array | null> {
	const mine = alias(groupMember, 'mine');
	const theirs = alias(groupMember, 'theirs');
	const sharedGroup = db
		.select({ one: sql`1` })
		.from(mine)
		.innerJoin(theirs, eq(theirs.groupId, mine.groupId))
		.where(and(eq(mine.userId, viewerId), eq(theirs.userId, ownerId)));
	const [row] = await db
		.select({ data: userPhoto.data })
		.from(userPhoto)
		.where(
			and(
				eq(userPhoto.userId, ownerId),
				eq(userPhoto.version, version),
				or(eq(userPhoto.userId, viewerId), exists(sharedGroup))
			)
		);
	return row?.data ?? null;
}
