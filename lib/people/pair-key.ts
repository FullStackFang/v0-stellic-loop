/** How a pair of classmates is named in the Who's close game, the smaller id first. Plain code: the game's page uses it too. */
export const pairOf = (a: string, b: string) => a < b ? `${a}.${b}` : `${b}.${a}`;
