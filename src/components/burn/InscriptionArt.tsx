import { ContentRenderer } from '@/components/preflight/ContentRenderer';
import type { Bitcoin } from '@/lib/burn-input';

/** What the inscription looks like, once it is found. */
export function InscriptionArt({
  inscriptionId,
  bitcoin,
}: {
  inscriptionId: string;
  bitcoin: Bitcoin;
}) {
  const { state, result } = bitcoin;
  if (state !== 'success' || !result?.exists || result.inscriptionId !== inscriptionId) return null;

  return (
    <ContentRenderer
      contentType={result.contentType}
      contentUrl={result.contentUrl}
      contentLength={result.contentLength}
      inscriptionId={inscriptionId}
    />
  );
}
