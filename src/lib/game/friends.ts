/** Friends who logged today first, newest first; then the rest by name. */
export function orderFriends<F extends { userId: string; name: string; loggedAt: Date | null }>(
	friends: F[]
): F[] {
	return friends.toSorted(
		(a, b) =>
			(b.loggedAt?.getTime() ?? 0) - (a.loggedAt?.getTime() ?? 0) ||
			a.name.localeCompare(b.name) ||
			a.userId.localeCompare(b.userId)
	);
}
