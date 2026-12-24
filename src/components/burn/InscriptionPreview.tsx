import { ContentRenderer } from '@/components/preflight/ContentRenderer';
import { bitcoinAnswer } from '@/lib/burn-input';
import type { ReviewFacts } from '@/lib/review-gate';

export function InscriptionPreview({ inscriptionId, bitcoin }: ReviewFacts) {
  const { state, result } = bitcoin;
  if (state !== 'success' || !result?.exists || result.inscriptionId !== inscriptionId) return null;

  return (
    <>
      <ContentRenderer
        contentType={result.contentType}
        contentUrl={result.contentUrl}
        contentLength={result.contentLength}
        inscriptionId={inscriptionId}
      />
      <p className="mt-2">{bitcoinAnswer(inscriptionId, bitcoin)}</p>
      {result.cursed && (
        <p className="mt-2 max-w-[65ch] text-quiet">
          This is a “cursed” inscription, an early kind with a negative number. It works like any
          other.
        </p>
      )}
    </>
  );
}
