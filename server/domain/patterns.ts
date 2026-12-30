/**
 * One pattern made of several, any of which may match. Each alternative goes
 * on its own line, so a long pattern can be read, and a change to it reviewed.
 */
export function anyOf(
  alternatives: RegExp[],
  {
    flags = "i",
    within = (any: string) => any,
  }: { flags?: string; within?: (any: string) => string } = {},
): RegExp {
  return new RegExp(within(alternatives.map(({ source }) => source).join("|")), flags);
}
