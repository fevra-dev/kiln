import Link from 'next/link';
import { TextLink } from './TextLink';

export function PageHeader() {
  return (
    <header className="flex items-center justify-between px-4 py-1 sm:px-8 sm:py-2">
      <Link href="/" className="inline-flex min-h-[44px] items-center gap-2 font-bold">
        <span aria-hidden="true" className="text-lg text-fire">
          ঌ
        </span>
        Kiln
      </Link>
      <TextLink href="/docs">Docs</TextLink>
    </header>
  );
}
