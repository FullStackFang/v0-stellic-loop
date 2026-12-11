// The club profile fields This or that asks about (openspec club-games-nyt D7). No server code here: the admin's form reads it.
export const FIELDS = ['when', 'budget_cents', 'does', 'size'] as const;
export type Field = typeof FIELDS[number];
export const FIELD_LABEL: Record<Field, string> = { when: 'When', budget_cents: 'Budget', does: 'What it does', size: 'How many' };
