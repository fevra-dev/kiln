'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Working } from '@/components/kiln/Working';
import { Field } from '@/components/ui/Field';
import { ShortId, shorten } from '@/components/ui/ShortId';
import { linkClass } from '@/components/ui/TextLink';
import { useNft } from '@/lib/hooks/useNft';
import { useNftList } from '@/lib/hooks/useNftList';
import type { ListedNft } from '@/lib/nft-list';
import { repeatedNames, searchNfts } from '@/lib/nft-search';
import { isValidPublicKey } from '@/lib/request-schemas';
import { NftPicture } from './NftPicture';

const ROWS_AT_FIRST = 6;
const ROWS_MORE = 24;
const NOTHING: ListedNft[] = [];

const count = (nfts: ListedNft[]) => nfts.length.toLocaleString('en-US');
const nameOf = ({ name }: ListedNft) => name ?? 'Unnamed NFT';

interface NftPickerProps {
  wallet: string | null;
  /** The chosen address, or nothing. */
  value: string;
  onChoose(address: string): void;
}

/** One field searches the wallet's NFTs by name and takes the address of any other. */
export function NftPicker({ wallet, value, onChoose }: NftPickerProps) {
  const list = useNftList(wallet);
  const loaded = typeof list === 'object' ? list : null;
  const nfts = loaded?.nfts ?? NOTHING;
  const repeated = useMemo(() => repeatedNames(nfts), [nfts]);
  const [query, setQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [rowCount, setRowCount] = useState(ROWS_AT_FIRST);
  const isChosen = isValidPublicKey(value) && !isTyping;
  const inList = nfts.find(({ id }) => id === value);
  const lookedUp = useNft(isChosen && !inList && list !== 'loading' ? value : null);
  const picker = useRef<HTMLDivElement>(null);
  const focusNext = useRef<string | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: focus moves after what was pressed is gone
  useEffect(() => {
    if (focusNext.current === null) return;
    picker.current?.querySelector<HTMLElement>(focusNext.current)?.focus();
    focusNext.current = null;
  }, [value, rowCount]);

  const search = (text: string) => {
    const { address } = searchNfts(nfts, text);
    const wasPasted = text.length > query.length + 1;
    setIsTyping(!wasPasted);
    setQuery(address !== null && wasPasted ? '' : text);
    setRowCount(ROWS_AT_FIRST);
    if (address !== null && wasPasted) focusNext.current = 'button[data-change]';
    onChoose(address ?? '');
  };

  if (isChosen) {
    const chosen = inList ?? lookedUp;
    return (
      <div ref={picker} className="flex items-center gap-4">
        <NftPicture src={chosen?.picture ?? null} size={64} />
        <div className="min-w-0">
          {chosen && <p className="font-bold [overflow-wrap:anywhere]">{nameOf(chosen)}</p>}
          <ShortId value={value}>
            <button
              type="button"
              data-change
              onClick={() => {
                focusNext.current = 'input';
                setQuery('');
                setRowCount(ROWS_AT_FIRST);
                onChoose('');
              }}
              className={linkClass}
            >
              Change
            </button>
          </ShortId>
          {repeated.has(value) && <SameName />}
        </div>
      </div>
    );
  }

  const { address, matches } = searchNfts(nfts, query);
  const isSearching = query.trim() !== '';

  const answer = () => {
    if (address !== null) return null;
    if (isSearching && matches.length === 0) {
      return nfts.length > 0
        ? 'No NFT here has that name, and it is not a Solana address.'
        : 'That is not a Solana address.';
    }
    if (loaded === null || nfts.length === 0) return null;
    if (isSearching) return `${count(matches)} of ${count(nfts)} NFTs`;
    return loaded.complete ? `${count(nfts)} ${nfts.length === 1 ? 'NFT' : 'NFTs'}` : null;
  };

  return (
    <div ref={picker}>
      <Field
        id="mint"
        label="Search by name, or paste an address"
        hint="The address of a compressed NFT is its asset ID."
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={query}
        onChange={(event) => search(event.target.value)}
      />
      <div className="mt-2">
        {list === 'loading' && <Working>Reading the NFTs in your wallet…</Working>}
        {matches.length > 0 && (
          <ul aria-label="NFTs in your wallet" className="border-t border-line">
            {matches.slice(0, rowCount).map((nft) => (
              <li key={nft.id} className="border-b border-line">
                <button
                  type="button"
                  onClick={() => {
                    focusNext.current = 'button[data-change]';
                    setIsTyping(false);
                    setQuery('');
                    onChoose(nft.id);
                  }}
                  className="flex w-full items-center gap-4 py-2 text-left hover:bg-line"
                >
                  <NftPicture src={nft.picture} size={64} />
                  <span className="min-w-0">
                    <span className="block font-bold [overflow-wrap:anywhere]">{nameOf(nft)}</span>
                    <span title={nft.id} className="block">
                      {shorten(nft.id)}
                    </span>
                    {repeated.has(nft.id) && <SameName />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p role="status" className="mt-2 min-h-[24px]">
          {answer()}
        </p>
        {matches.length > rowCount && (
          <button
            type="button"
            onClick={(event) => {
              if (document.activeElement === event.currentTarget) {
                focusNext.current = `li:nth-child(${rowCount + 1}) button`;
              }
              setRowCount(rowCount + ROWS_MORE);
            }}
            className={linkClass}
          >
            Show more
          </button>
        )}
        {list === 'failed' && <p>The list did not load. You can paste an address.</p>}
        {loaded && nfts.length === 0 && (
          <p>This wallet holds no NFTs that we can list. You can paste an address.</p>
        )}
        {loaded?.complete === false && (
          <p>Showing the first 1,000. Paste an address for the others.</p>
        )}
      </div>
    </div>
  );
}

function SameName() {
  return <span className="block">Same name as another NFT here</span>;
}
