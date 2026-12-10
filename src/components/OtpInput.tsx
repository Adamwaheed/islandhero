"use client";
import { useT } from "./Lang";
import { useEffect, useRef, useState } from "react";

/** One box for the 6-digit code. Calls onComplete as soon as all six are in; a pasted "123 456" works too. */
export default function OtpInput({ onComplete, disabled, resetKey }: { onComplete: (code: string) => void; disabled?: boolean; resetKey?: number }) {
  const [code, setCode] = useState("");
  const label = useT().x.code;
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCode("");
    box.current?.focus();
  }, [resetKey]);

  return (
    <div className="otp" dir="ltr">
      <input
        ref={box}
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label={label}
        placeholder={label}
        value={code}
        readOnly={disabled} // not `disabled`, which would close the phone's keyboard while we check
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "").slice(0, 6);
          setCode(v);
          if (v.length === 6 && v !== code) onComplete(v);
        }}
      />
    </div>
  );
}
