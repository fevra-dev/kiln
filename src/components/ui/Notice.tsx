import type { ReactNode } from 'react';

export function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="max-w-[65ch] border border-ink p-4 [overflow-wrap:anywhere]">
      <p className="font-bold">{title}</p>
      {children && <div className="mt-2">{children}</div>}
    </div>
  );
}
