export const CATEGORIES = ["Medical", "Transport", "Food & water", "Flood or fire", "Elderly care", "Power out", "Someone to talk to", "Story for a child", "Other"] as const;
export type Category = (typeof CATEGORIES)[number];

const KEYWORDS: [Category, RegExp][] = [
  ["Medical", /hospital|clinic|doctor|medic|sick|\bill\b|fever|pain|bleed|injur|fell|fall|faint|breath|pregnan|dialysis|ambulance|blood|medicine|pharmacy|wound|hurt/i],
  ["Story for a child", /\bstor(y|ies)\b|bedtime|(child|kid|son|daughter|baby)\w* (is|are) (scared|afraid|crying|frightened)|calm (my|the|our) (child|kid|son|daughter)/i],
  ["Someone to talk to", /scared|afraid|frightened|panic|anxious|anxiety|stress|can'?t sleep|cannot sleep|talk to someone|someone to talk|depress|lonely|crying|worried sick/i],
  ["Power out", /power (cut|out|is out|failure)|no power|no electricity|electricity|blackout|black out|no current|current (is )?(gone|cut|off)|generator/i],
  ["Flood or fire", /flood|water came|rain|fire|smoke|burn|storm|swell|roof|leak/i],
  ["Transport", /\b(ride|lift|drive|car|taxi|bike|boat|ferry|airport|transport|drop)\b|take (him|her|me|my)|pick (me|him|her) up/i],
  ["Elderly care", /elder|old (man|woman|lady)|grand(ma|pa|mother|father)|alone|aged|wheelchair/i],
  ["Food & water", /food|hungry|meal|grocer|water bottle|drinking water|rice|milk|baby food/i],
];

export function guessCategory(text: string): Category {
  for (const [c, re] of KEYWORDS) if (re.test(text)) return c;
  return "Other";
}

/**
 * Categorise with Claude when ANTHROPIC_API_KEY is set (4 s budget), otherwise by keywords.
 * Works for English and Dhivehi text.
 */
export async function categorize(text: string): Promise<{ category: Category; by: "ai" | "keywords" | "person" }> {
  const fallback = { category: guessCategory(text), by: "keywords" as const };
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return fallback;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: AbortSignal.timeout(4000),
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
        max_tokens: 20,
        messages: [
          {
            role: "user",
            content:
              `Classify this request for urgent neighbourly help into exactly one category from: ${CATEGORIES.join(", ")}. ` +
              `It may be in English or Dhivehi. Answer with the category name only.\n\nRequest: ${JSON.stringify(text)}`,
          },
        ],
      }),
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    const answer = (data.content?.find((c) => c.type === "text")?.text || "").trim().toLowerCase();
    const hit = CATEGORIES.find((c) => answer.startsWith(c.toLowerCase()));
    return hit ? { category: hit, by: "ai" } : fallback;
  } catch {
    return fallback;
  }
}
