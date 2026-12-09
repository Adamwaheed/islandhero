/** Normalise a Maldivian number to +960XXXXXXX. Returns null if it isn't 7 digits after the country code. */
export function normalizePhone(input: string): string | null {
  const digits = String(input || "").replace(/\D/g, "").replace(/^00/, "").replace(/^960(?=\d{7}$)/, "");
  return /^\d{7}$/.test(digits) ? "+960" + digits : null;
}

/** +9607771234 -> +960 777 1234 */
export function prettyPhone(p: string): string {
  const m = /^\+960(\d{3})(\d{4})$/.exec(p);
  return m ? `+960 ${m[1]} ${m[2]}` : p;
}

export function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function jsonError(e: unknown) {
  if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}
