import type { InputHTMLAttributes, ReactNode } from "react";

/** Text input with a leading icon. All attributes go to the input unchanged. */
export default function TextInput({ icon, ...props }: InputHTMLAttributes<HTMLInputElement> & { icon: ReactNode }) {
  return (
    <div className="input-wrap">
      <span className="input-icon">{icon}</span>
      <input {...props} className="input" />
    </div>
  );
}
