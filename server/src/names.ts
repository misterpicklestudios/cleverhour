import { englishDataset, englishRecommendedTransformers, RegExpMatcher } from "obscenity";
import { cleanName, nameFits } from "../../shared/ranking";

const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
const EXTRA = /hitler|nazi|admin|moderator|cleverhour|kanker|tering|hoer|kut\b|neger|klootzak|mongool/i;

/** The name to store, or null if it is not allowed. */
export function checkName(input: unknown, max?: number): string | null {
  if (typeof input !== "string") return null;
  const name = cleanName(input);
  if (!nameFits(name, max)) return null;
  const plain = name.replace(/[\s_.-]/g, "");
  return matcher.hasMatch(name) || matcher.hasMatch(plain) || EXTRA.test(plain) ? null : name;
}
