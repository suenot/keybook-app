/** One count in a language's own plural form, by the CLDR rules the browser knows. */
export type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

/** A counter for one language: # in a form becomes the number, written the way that language writes it. */
export const plural = (lang: string) => {
  const rules = new Intl.PluralRules(lang);
  const num = new Intl.NumberFormat(lang);
  return (n: number, f: Forms) => (f[rules.select(n)] ?? f.other).replace('#', num.format(n));
};
