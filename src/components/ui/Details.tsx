import type { ReactNode } from 'react';

export function Details({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="group/details border-t border-line">
      <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="group-open/details:hidden">
          +
        </span>
        <span aria-hidden="true" className="hidden group-open/details:inline">
          −
        </span>
        {summary}
      </summary>
      <div className="pb-4 [overflow-wrap:anywhere]">{children}</div>
    </details>
  );
}
