/** 1st, 2nd, 3rd, 4th. */
export const ordinal = (n: number) => {
  const end = { one: "st", two: "nd", few: "rd", other: "th" } as Record<string, string>;
  return `${n}${end[new Intl.PluralRules("en", { type: "ordinal" }).select(n)]}`;
};
