"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import "../styles/password-field.css";

type Props = {
  label: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  maxLength?: number;
};

export function PasswordField({ label, name, autoComplete, minLength, maxLength }: Props) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const target =
    name === "confirm" || name === "confirmation" ? "password confirmation" : label.toLowerCase();
  const Icon = visible ? EyeOff : Eye;

  return (
    <div className="password-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-input-wrap">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          minLength={minLength}
          maxLength={maxLength}
          spellCheck={false}
          autoCapitalize="none"
          required
        />
        <button
          type="button"
          aria-label={`${visible ? "Hide" : "Show"} ${target}`}
          aria-controls={id}
          onClick={() => setVisible((value) => !value)}
        >
          <Icon size={19} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
