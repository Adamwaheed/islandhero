"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

// One id per browser tab, only for as long as the page is open. Nothing is saved on the device.
let tab = "";
const tabId = () => (tab ||= Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join(""));

/** Tells the server this page is on screen, so "here now" is real. Hidden tabs don't count. */
export default function Presence() {
  const path = usePathname();
  useEffect(() => {
    const send = (body: object) => fetch("/api/presence", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: tabId(), ...body }) }).catch(() => {});
    const beat = () => { if (document.visibilityState === "visible") send({ path }); };
    const gone = () => send({ leave: true });
    const seen = () => (document.visibilityState === "visible" ? beat() : gone());
    beat();
    const t = setInterval(beat, 15_000);
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("pagehide", gone);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", seen); window.removeEventListener("pagehide", gone); };
  }, [path]);
  return null;
}
