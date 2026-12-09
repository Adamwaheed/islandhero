"use client";
import { useEffect, useRef } from "react";
import { useT } from "./Lang";

/** Six single-digit boxes. Calls onComplete with the full code; supports paste and backspace. */
export default function OtpInput({ onComplete, disabled, resetKey }: { onComplete: (code: string) => void; disabled?: boolean; resetKey?: number }) {
  const t = useT();
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    refs.current.forEach((el) => el && (el.value = ""));
    refs.current[0]?.focus();
  }, [resetKey]);

  const check = () => {
    const v = refs.current.map((el) => el?.value || "").join("");
    if (v.length === 6) onComplete(v);
  };

  return (
    <div className="otp" dir="ltr">
      {Array.from({ length: 6 }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          disabled={disabled}
          aria-label={t.common.digit(i + 1)}
          onChange={(e) => {
            e.target.value = e.target.value.replace(/\D/g, "").slice(-1);
            if (e.target.value) refs.current[i + 1]?.focus();
            check();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !e.currentTarget.value) refs.current[i - 1]?.focus();
          }}
          onPaste={(e) => {
            const v = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            if (v.length === 6) {
              e.preventDefault();
              v.split("").forEach((c, j) => refs.current[j] && (refs.current[j]!.value = c));
              onComplete(v);
            }
          }}
        />
      ))}
    </div>
  );
}
