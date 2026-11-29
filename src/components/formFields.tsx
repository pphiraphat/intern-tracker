"use client";
// Shared form inputs (add page + edit page): label, optional "*" for required, and a yellow highlight
// with a hint when the AI was unsure or the posting did not say.
// `dense` = smaller boxes on desktop (edit page fits one screen); phones keep 16px text / 44px targets.
import { useId } from "react";
import { IconChevronDown } from "./icons";

// 16px text on mobile so iOS Safari doesn't zoom in on focus; 15px from lg up.
export const boxBase = "min-h-11 w-full rounded-[14px] border px-3.5 py-2.5 text-base focus:outline-none lg:text-[15px]";
const denseBox = "lg:min-h-9 lg:rounded-[10px] lg:px-3 lg:py-1.5 lg:text-sm";
const labelCls = (dense?: boolean) => `flex flex-col ${dense ? "gap-1.5 lg:gap-1" : "gap-1.5"}`;
const labelText = (dense?: boolean) => `${dense ? "text-[13px] lg:text-xs" : "text-[13px]"} font-medium text-muted`;
const box = (warn?: boolean, dense?: boolean) => `${boxBase} ${dense ? denseBox : ""} ${warn ? "border-warn-field bg-warn-bg" : "border-field-line bg-page"}`;

/** Empty → the posting didn't say (use the field's own hint). Filled but flagged → the AI wasn't sure. */
const hintFor = (hint: string | undefined, value: unknown) => (value ? UNSURE_HINT : hint);
const UNSURE_HINT = "AI ไม่แน่ใจ — ตรวจอีกครั้ง";

type Common = { label: string; warn?: boolean; hint?: string; dense?: boolean };

function Hint({ id, text }: { id: string; text?: string }) {
  return text ? (
    <span id={id} className="text-xs text-warn-text">
      {text}
    </span>
  ) : null;
}

function Label({ label, required, dense }: { label: string; required?: boolean; dense?: boolean }) {
  return (
    <span className={labelText(dense)}>
      {label}
      {required && <span aria-hidden className="text-st-rejected-fg"> *</span>}
    </span>
  );
}

export function Field({ label, warn, hint, dense, required, ...rest }: Common & React.InputHTMLAttributes<HTMLInputElement>) {
  const hintId = useId();
  const showHint = warn ? hintFor(hint, rest.value ?? rest.defaultValue) : undefined;
  return (
    <label className={labelCls(dense)}>
      <Label label={label} required={required} dense={dense} />
      <input {...rest} required={required} aria-describedby={showHint ? hintId : undefined} className={box(warn, dense)} />
      <Hint id={hintId} text={showHint} />
    </label>
  );
}

export function SelectField({
  name,
  label,
  options,
  defaultValue,
  value,
  onChange,
  placeholder,
  required,
  warn,
  hint,
  dense,
}: Common & {
  name: string;
  options: readonly string[];
  /** uncontrolled */
  defaultValue?: string;
  /** controlled (use with onChange) */
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  const hintId = useId();
  const showHint = warn ? hintFor(hint, value ?? defaultValue) : undefined;
  const valueProps = value !== undefined ? { value, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange?.(e.target.value) } : { defaultValue };
  return (
    <label className={labelCls(dense)}>
      <Label label={label} required={required} dense={dense} />
      <span className="relative">
        <select name={name} {...valueProps} required={required} aria-describedby={showHint ? hintId : undefined} className={`${box(warn, dense)} appearance-none pr-9`}>
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <IconChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
      </span>
      <Hint id={hintId} text={showHint} />
    </label>
  );
}

export function TextArea({ label, warn, hint, dense, ...rest }: Common & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const hintId = useId();
  const showHint = warn ? hintFor(hint, rest.value ?? rest.defaultValue) : undefined;
  return (
    <label className={labelCls(dense)}>
      <Label label={label} dense={dense} />
      <textarea rows={3} {...rest} aria-describedby={showHint ? hintId : undefined} className={`${box(warn, dense)} resize-y leading-relaxed`} />
      <Hint id={hintId} text={showHint} />
    </label>
  );
}
