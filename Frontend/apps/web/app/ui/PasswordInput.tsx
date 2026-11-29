"use client";

import { useState, type InputHTMLAttributes } from "react";
import { EyeIcon, EyeOffIcon, LockIcon } from "./icons";

/** Password input with a lock icon and a show/hide button. Other attributes go to the input unchanged. */
export default function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="input-wrap input-wrap--toggle">
      <span className="input-icon">
        <LockIcon />
      </span>
      <input {...props} type={visible ? "text" : "password"} className="input" />
      <button
        type="button"
        className="input-toggle"
        aria-label="Show password"
        aria-controls={props.id}
        aria-pressed={visible}
        onClick={() => setVisible((value) => !value)}
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </div>
  );
}
