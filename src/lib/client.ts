import { ago as agoIn, translateError } from "./i18n";

/** Small fetch helper for client components: returns JSON or throws the server's error message. */
export async function api<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? { cache: "no-store" } : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: string }).error || "Something went wrong. Please try again.";
    throw new Error(translateError(msg, document.documentElement.lang === "dv" ? "dv" : "en"));
  }
  return data as T;
}

/** "5 min ago", in English unless given another dictionary. */
export const ago = agoIn;

export const statusLabel: Record<string, string> = {
  open: "Waiting for a Hero",
  accepted: "Hero on the way",
  done: "Completed",
  cancelled: "Closed",
};
