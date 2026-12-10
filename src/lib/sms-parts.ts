/** How many SMS a message costs: 160 plain letters each (153 when split), or 70 (67) once it has Dhivehi, emoji or the like. */
const PLAIN = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[\]~|€]*$/;

export const SMS_PREFIX = "IslandHero: ";
export const SMS_MAX_PARTS = 3;

export function smsParts(text: string): number {
  if (PLAIN.test(text)) {
    const n = text.length + (text.match(/[\^{}\\[\]~|€]/g)?.length ?? 0); // these count twice
    return n <= 160 ? 1 : Math.ceil(n / 153);
  }
  return text.length <= 70 ? 1 : Math.ceil(text.length / 67);
}
