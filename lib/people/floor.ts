// The privacy floor (openspec member-control D5): a count shown to a group, or to anyone but the person it is about,
// is shown only when at least FLOOR people make it up, so no number describes one or two people. Home, insights, the
// totals of members' conditions and the pilot's numbers all use this one helper. Plain counts of answers to the
// group's own ask ("Waiting on 2 people") are not about personal details and do not use it.

export const FLOOR = 3;
/** Whether a count of people may be shown. */
export const atFloor = (people: number) => people >= FLOOR;
/** The rows whose count of people may be shown. */
export const floorRows = <T>(rows: readonly T[], people: (row: T) => number): T[] => rows.filter(row => atFloor(people(row)));
