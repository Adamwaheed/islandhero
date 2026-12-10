"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { AreaOption } from "@/lib/areas-data";

/** Lowercase, strip accents and apostrophes so "male" finds "Malé" and "veligandu" finds "Veligan'du". */
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’`]/g, "").toLowerCase().trim();
const KIND: Record<string, string> = { city: "Malé City", island: "Island", resort: "Resort" };
const SECTION: Record<string, string> = { city: "Malé City", island: "Inhabited islands", resort: "Resorts" };
const MAX = 80; // rows rendered at once; typing narrows the list

/**
 * Searchable location picker (an accessible combobox) over every Malé City area, inhabited island and resort.
 * Matches the name, the atoll ("Haa Dhaalu", "HDh") and common alternative spellings.
 * Type to filter, ↑/↓ to move, Enter to choose, Esc to close. Only listed locations can be chosen.
 */
export default function IslandPicker({
  options, value, onChange, id, placeholder = "Search island, resort or atoll", variant = "plain",
}: {
  options: AreaOption[];
  value: string;
  onChange: (v: string) => void;
  id?: string;
  placeholder?: string;
  variant?: "plain" | "boxed";
}) {
  const autoId = useId();
  const inputId = id || `ip-${autoId}`;
  const listId = `${inputId}-list`;
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const index = useMemo(
    () => options.map((o) => ({ o, name: fold(o.name), atoll: fold(o.atoll), all: fold(`${o.name} ${o.atoll} ${o.keywords}`) })),
    [options],
  );
  useEffect(() => { if (value) setQuery(value); }, [value]); // not when typing over a choice empties it

  const { matches, total } = useMemo(() => {
    const q = fold(query);
    if (!q || query === value) return { matches: options.slice(0, MAX), total: options.length };
    const words = q.split(/\s+/);
    const hit = index.filter((x) => words.every((w) => x.all.includes(w)));
    // names that start with the text first, then names containing it, then atoll/keyword matches
    const rank = (x: (typeof index)[number]) =>
      x.name.startsWith(q) || x.name.split(/[ .(]+/).some((p) => p.startsWith(q)) || x.atoll.startsWith(q) ? 0 : x.name.includes(q) ? 1 : 2;
    const sorted = hit.map((x, i) => [rank(x), i, x.o] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((t) => t[2]);
    return { matches: sorted.slice(0, MAX), total: sorted.length };
  }, [query, value, options, index]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(value);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [value]);

  const choose = (v: string) => {
    onChange(v);
    setQuery(v);
    setOpen(false);
  };
  const browsing = !fold(query) || query === value;

  return (
    <div className={`ipick ${variant}`} ref={wrap}>
      <input
        id={inputId}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={query}
        onFocus={(e) => { setOpen(true); e.currentTarget.select(); }}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); if (value) onChange(""); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, matches.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter") { if (open && matches[active]) { e.preventDefault(); choose(matches[active].name); } }
          else if (e.key === "Escape") { setOpen(false); setQuery(value); }
          else if (e.key === "Tab" && open && matches.length === 1) choose(matches[0].name);
        }}
      />
      <svg className="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4-4" />
      </svg>
      {open && (
        <ul className="ipick-list" id={listId} role="listbox" ref={list}>
          {matches.length ? matches.map((o, i) => (
            <li key={o.name} role="presentation" className="ipick-row">
              {browsing && (i === 0 || matches[i - 1].kind !== o.kind) && <div className="ipick-sec">{SECTION[o.kind]}</div>}
              <div
                id={`${listId}-${i}`}
                data-i={i}
                role="option"
                aria-selected={o.name === value}
                className={`ipick-opt${i === active ? " on" : ""}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => { e.preventDefault(); choose(o.name); }}
              >
                <span className="nm">{o.name}</span>
                <span className="meta">{o.kind === "city" ? "Malé City" : `${KIND[o.kind]} · ${o.atoll}`}{o.name === value ? " ✓" : ""}</span>
              </div>
            </li>
          )) : <li className="none">No island or resort matches “{query}”</li>}
          {total > matches.length && <li className="more">{browsing ? `Type to search all ${total} places` : `${total - matches.length} more — keep typing to narrow it down`}</li>}
        </ul>
      )}
    </div>
  );
}
