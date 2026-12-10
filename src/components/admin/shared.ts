export type Status = "open" | "accepted" | "done" | "cancelled";

export const STATUSES: { key: Status; title: string }[] = [
  { key: "open", title: "Waiting" },
  { key: "accepted", title: "In progress" },
  { key: "done", title: "Done" },
  { key: "cancelled", title: "Closed" },
];
export const LABEL = Object.fromEntries(STATUSES.map((s) => [s.key, s.title])) as Record<string, string>;

export const pretty = (p: string | null) => (p ? p.replace(/^\+960(\d{3})(\d{4})$/, "+960 $1 $2") : "—");
export const when = (t: number) => new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** How long since t: "under a minute", "14 min", "3 h", "2 d". */
export function since(t: number) {
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return "under a minute";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} d`;
}

export async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Something went wrong.");
  return data as T;
}
