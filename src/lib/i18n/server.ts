import { cookies } from "next/headers";
import { DICTS, isLang, LANG_COOKIE, type Lang } from ".";

/** The visitor's language from their cookie; English until they choose. */
export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(v) ? v : "en";
}

export async function getDict() {
  return DICTS[await getLang()];
}
