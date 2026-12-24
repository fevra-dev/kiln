import type { ListedNft } from './nft-list';
import { isValidPublicKey } from './request-schemas';

const comparable = (text: string) =>
  text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

export function searchNfts(
  nfts: ListedNft[],
  query: string,
): { address: string | null; matches: ListedNft[] } {
  const typed = query.trim();
  if (isValidPublicKey(typed)) {
    return { address: typed, matches: nfts.filter(({ id }) => id === typed) };
  }
  const wanted = comparable(typed);
  const matches =
    wanted === '' ? nfts : nfts.filter(({ name }) => name && comparable(name).includes(wanted));
  return { address: null, matches };
}

/** The addresses of all NFTs whose name another one in the list has too. */
export function repeatedNames(nfts: ListedNft[]): ReadonlySet<string> {
  const idsByName = new Map<string, string[]>();
  for (const { id, name } of nfts) {
    if (name === null) continue;
    const key = comparable(name);
    idsByName.set(key, [...(idsByName.get(key) ?? []), id]);
  }
  return new Set([...idsByName.values()].filter((ids) => ids.length > 1).flat());
}
