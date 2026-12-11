import { DICTS, type Lang } from ".";

/** The page's language. English only; an old "lang" cookie from the Dhivehi version is ignored. */
export async function getLang(): Promise<Lang> {
  return "en";
}

export async function getDict() {
  return DICTS[await getLang()];
}
