import Link from 'next/link';
import { KilnCanvas } from '@/components/kiln/KilnCanvas';
import { buttonClass } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { TextLink } from '@/components/ui/TextLink';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col supports-[height:100svh]:min-h-[100svh]">
      <PageHeader />
      <main className="flex flex-1 flex-col">
        <KilnCanvas className="mx-2 min-h-[200px] flex-1 sm:mx-8" />
        <div className="mx-auto w-full max-w-[1240px] px-4 pb-4 pt-4 sm:px-8 sm:pb-8 sm:pt-6 min-[960px]:flex min-[960px]:items-end min-[960px]:justify-between min-[960px]:gap-8">
          <div>
            <h1 className="whitespace-nowrap text-lg font-bold sm:text-xl">Solana → Bitcoin</h1>
            <p className="mt-2 text-quiet">
              <span className="inline-block">Teleburn your NFT.</span>{' '}
              <span className="inline-block">Permissionless. Permanent.</span>
            </p>
          </div>
          <div className="mt-4 flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 min-[960px]:mt-0">
            <Link href="/teleburn" className={`${buttonClass} w-full sm:w-auto`}>
              Start a teleburn
            </Link>
            <TextLink href="/verify">Check an NFT</TextLink>
            <TextLink href="/history">My teleburns</TextLink>
          </div>
        </div>
      </main>
    </div>
  );
}
