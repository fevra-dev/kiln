import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { TextLink } from '@/components/ui/TextLink';
import { DOCS, docForPath, REPOSITORY } from '@/lib/docs';

export const metadata: Metadata = {
  title: 'Docs | Kiln',
  description: 'How to teleburn an NFT with Kiln, and how the protocol works.',
};

const GROUPS = ['Using Kiln', 'For developers'] as const;

/** Old links name a file: /docs?doc=/docs/USER_GUIDE.md */
export default async function DocsPage({
  searchParams,
}: {
  searchParams: Promise<{ doc?: string | string[] }>;
}) {
  const { doc } = await searchParams;
  const asked = typeof doc === 'string' ? docForPath(doc) : null;
  if (asked !== null) redirect(`/docs/${asked.slug}`);

  return (
    <>
      <PageHeader />
      <main className="mx-auto w-full max-w-[760px] px-4 pb-16 pt-4 sm:px-8 sm:pt-8">
        <h1 className="text-lg font-bold sm:text-xl">Docs</h1>
        {GROUPS.map((group) => (
          <section key={group} className="mt-8">
            <h2 className="border-b border-line pb-2 text-quiet">{group}</h2>
            <ul>
              {DOCS.filter((entry) => entry.group === group).map(({ slug, title, summary }) => (
                <li key={slug} className="mt-4">
                  <TextLink href={`/docs/${slug}`}>{title}</TextLink>
                  <p>{summary}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="mt-16 flex flex-wrap gap-x-8 border-t border-line pt-4">
          <TextLink href={REPOSITORY}>Kiln on GitHub</TextLink>
          <TextLink href="https://twitter.com/fevra_">Kiln on Twitter</TextLink>
        </p>
      </main>
    </>
  );
}
