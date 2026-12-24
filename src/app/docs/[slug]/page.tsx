import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { TextLink } from '@/components/ui/TextLink';
import { DOCS, renderDoc } from '@/lib/docs';

type Params = Promise<{ slug: string }>;

export const dynamicParams = false;
export const generateStaticParams = () => DOCS.map(({ slug }) => ({ slug }));

const docFor = async (params: Params) => {
  const { slug } = await params;
  return DOCS.find((doc) => doc.slug === slug) ?? notFound();
};

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { title, summary } = await docFor(params);
  return { title: `${title} | Kiln`, description: summary };
}

export default async function DocPage({ params }: { params: Params }) {
  const html = await renderDoc(await docFor(params));
  return (
    <>
      <PageHeader />
      <main className="mx-auto w-full max-w-[760px] px-4 pb-16 pt-4 sm:px-8 sm:pt-8">
        <TextLink href="/docs">All documents</TextLink>
        <article className="doc mt-4" dangerouslySetInnerHTML={{ __html: html }} />
      </main>
    </>
  );
}
