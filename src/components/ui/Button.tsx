import { type ButtonHTMLAttributes, type MouseEvent, useId } from 'react';

export const shapeClass =
  'inline-flex min-h-[48px] items-center justify-center px-8 text-base font-bold';

export const buttonClass = `${shapeClass} bg-fire text-ground hover:bg-link`;

export const waitingClass = `${shapeClass} cursor-not-allowed border border-field text-quiet`;

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'disabled' | 'aria-disabled'> & {
  /** What the user still has to do. While it is set, pressing the button does nothing. */
  missing?: string;
};

export function Button({
  missing,
  onClick,
  className = '',
  type = 'button',
  ...rest
}: ButtonProps) {
  const missingId = useId();
  const refuse = (event: MouseEvent) => event.preventDefault();

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <button
        {...rest}
        type={type}
        onClick={missing ? refuse : onClick}
        aria-disabled={missing ? true : undefined}
        aria-describedby={missing ? missingId : rest['aria-describedby']}
        className={`${missing ? waitingClass : buttonClass} ${className}`}
      />
      {missing && (
        <p id={missingId} className="text-quiet">
          {missing}
        </p>
      )}
    </div>
  );
}
