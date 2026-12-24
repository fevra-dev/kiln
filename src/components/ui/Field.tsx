import type { InputHTMLAttributes } from 'react';

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
};

export function Field({ id, label, hint, error, className = '', ...rest }: FieldProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ');

  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-bold">
        {label}
      </label>
      <input
        {...rest}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`block min-h-[48px] w-full border bg-ground px-4 text-base text-ink ${error ? 'border-ink' : 'border-field'} ${className}`}
      />
      {hint && (
        <p id={hintId} className="mt-2 max-w-[65ch] text-sm text-quiet">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-2 max-w-[65ch] font-bold">
          {error}
        </p>
      )}
    </div>
  );
}
