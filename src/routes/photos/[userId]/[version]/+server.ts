import { error } from '@sveltejs/kit';
import { loadPhoto } from '#lib/server/photos.ts';
import { requireDb } from '#lib/server/request.ts';
import type { RequestHandler } from './$types';

/** One person's photo. Not found is the only refusal, so it never says whether a photo exists. */
export const GET: RequestHandler = async ({ locals, params }) => {
	const db = requireDb('Photos are not available right now.');
	const photo = locals.user && (await loadPhoto(db, locals.user.id, params.userId, params.version));
	if (!photo) error(404, 'Not found');
	return new Response(new Uint8Array(photo), {
		headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=3600' }
	});
};
