// Friend groups (spec §3.9): a named circle with an invite link; members see each other's cards.
import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth.ts';

export const group = pgTable('group', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	emoji: text('emoji').notNull().default('✨'),
	icon: text('icon').notNull().default('sparkle'),
	createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const groupMember = pgTable(
	'group_member',
	{
		groupId: text('group_id')
			.notNull()
			.references(() => group.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		role: text('role').$type<'owner' | 'member'>().notNull(),
		joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		primaryKey({ columns: [table.groupId, table.userId] }),
		index('group_member_user_id_idx').on(table.userId),
		check('group_member_role_check', sql`${table.role} in ('owner', 'member')`)
	]
);

/** A month's shared goal (M19), set the first time it is needed. `reachedAt` never goes back. */
export const groupGoal = pgTable(
	'group_goal',
	{
		groupId: text('group_id')
			.notNull()
			.references(() => group.id, { onDelete: 'cascade' }),
		/** YYYY-MM. */
		month: text('month').notNull(),
		goal: integer('goal').notNull(),
		reachedAt: timestamp('reached_at', { withTimezone: true })
	},
	(table) => [primaryKey({ columns: [table.groupId, table.month] })]
);

/** What someone added to a month's total before they left; gone with their account. */
export const groupGoalLeaver = pgTable(
	'group_goal_leaver',
	{
		groupId: text('group_id')
			.notNull()
			.references(() => group.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		month: text('month').notNull(),
		added: integer('added').notNull(),
		/** YYYY-MM-DD, their own date; days up to it are already in `added`. */
		leftOn: text('left_on').notNull()
	},
	(table) => [primaryKey({ columns: [table.groupId, table.userId, table.month] })]
);
