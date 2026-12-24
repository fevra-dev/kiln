import Link from 'next/link';
import type { ReactNode } from 'react';

export const linkClass =
  'inline-flex min-h-[44px] items-center text-link underline underline-offset-4 hover:text-ink';

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  if (href.startsWith('https:')) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={linkClass}>
      {children}
    </Link>
  );
}
