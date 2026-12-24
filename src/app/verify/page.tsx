'use client';

/** Anyone can check here whether a Solana NFT was teleburned, and follow the proof. */

import { useState } from 'react';
import { CopyButton } from '@/components/ui/CopyButton';
import { isValidPublicKey } from '@/lib/request-schemas';
import type { VerifyResult } from '@/lib/verify-teleburn';

const STATUS_TEXT: Record<VerifyResult['status'], { title: string; detail: string }> = {
  teleburned: {
    title: 'TELEBURNED TO BITCOIN',
    detail: 'One confirmed transaction burned this NFT and recorded the inscription below.',
  },
  reissued: {
    title: 'TELEBURNED, BUT A COPY EXISTS',
    detail:
      'One confirmed transaction burned a copy of this NFT and recorded the inscription below. Its issuer kept the right to make more, and at least one copy exists on Solana now.',
  },
  burned: {
    title: 'BURNED, BUT NOT TELEBURNED',
    detail: 'This NFT no longer exists, and no teleburn record was found for it.',
  },
  active: {
    title: 'NOT BURNED',
    detail: 'This NFT still exists on Solana.',
  },
  inconclusive: {
    title: 'COULD NOT TELL',
    detail: 'The history of this address could not be checked completely. This is not a "no".',
  },
};

export default function VerifyPage() {
  const [mintAddress, setMintAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    setError(null);
    if (!isValidPublicKey(mintAddress)) {
      setError('That is not a valid Solana address.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mint: mintAddress }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Verification failed.');
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-terminal-bg text-terminal-text font-mono p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <a
                href="/"
                className="text-4xl text-terminal-text glow-text hover:text-matrix-red transition-colors"
                title="Return to Home"
              >
                ঌ
              </a>
              <h1 className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-bold text-terminal-text glow-text">
                [ Teleburn Verification ]
              </h1>
            </div>
          </div>
          <p className="text-lg text-matrix-red mb-2">
            <span className="text-terminal-prompt">$</span> verify_teleburn
          </p>
        </div>

        {/* Verification Form */}
        <div className="terminal-window mb-6" style={{ animation: 'none' }}>
          <div className="terminal-window-header">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-matrix-red animate-pulse-red"></div>
              <div className="w-3 h-3 rounded-full bg-matrix-red/50"></div>
              <div className="w-3 h-3 rounded-full bg-matrix-red/30"></div>
            </div>
            <div className="text-xs">VERIFY_STATUS // Public Lookup</div>
          </div>
          <div className="terminal-window-content p-8">
            <form onSubmit={handleVerify} className="space-y-6">
              <div>
                <label htmlFor="mint" className="block mb-2 text-sm font-bold">
                  <span className="text-terminal-prompt">→</span> SOLANA NFT ADDRESS
                </label>
                <input
                  id="mint"
                  type="text"
                  value={mintAddress}
                  onChange={(e) => setMintAddress(e.target.value.trim())}
                  placeholder="e.g., 7xKXy9H8P3ZYQEXxf5..."
                  className="w-full px-4 py-3 bg-black/60 border border-terminal-text/30 text-terminal-text font-mono focus:outline-none focus:border-terminal-text focus:shadow-glow-red"
                  disabled={loading}
                />
                {error && (
                  <div className="mt-2 text-sm" role="alert">
                    {error}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={loading || !mintAddress}
                className="terminal-button w-full py-3"
              >
                {loading ? 'VERIFYING...' : 'VERIFY TELEBURN STATUS'}
              </button>
            </form>
          </div>
        </div>

        {result && (
          <div className="terminal-window" style={{ animation: 'none' }}>
            <div className="terminal-window-header">
              <h2 className="text-sm font-bold">VERIFICATION RESULT</h2>
            </div>
            <div className="terminal-window-content p-8">
              <div className={`status-banner ${result.status}`} role="status">
                <div className="status-title">{STATUS_TEXT[result.status].title}</div>
                <div className="text-sm">{STATUS_TEXT[result.status].detail}</div>
              </div>

              <dl className="result-grid">
                <div className="result-row">
                  <dt className="result-label">{result.compressed ? 'Asset ID' : 'Mint'}</dt>
                  <dd>
                    <CopyButton text={result.mint} size="sm" />
                  </dd>
                </div>
                {result.teleburn && (
                  <>
                    <div className="result-row">
                      <dt className="result-label">Inscription</dt>
                      <dd>
                        <a
                          href={`https://ordinals.com/inscription/${result.teleburn.inscriptionId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline break-all text-sm"
                        >
                          {result.teleburn.inscriptionId}
                        </a>
                      </dd>
                    </div>
                    <div className="result-row">
                      <dt className="result-label">Burn transaction</dt>
                      <dd>
                        <a
                          href={`https://orb.helius.dev/tx/${result.teleburn.signature}?tab=instructions`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline break-all text-sm"
                        >
                          {result.teleburn.signature}
                        </a>
                      </dd>
                    </div>
                    <div className="result-row">
                      <dt className="result-label">Burned by</dt>
                      <dd>
                        <CopyButton text={result.teleburn.burner} size="sm" />
                      </dd>
                    </div>
                    {result.teleburn.blockTime !== null && (
                      <div className="result-row">
                        <dt className="result-label">Time</dt>
                        <dd className="text-sm">
                          {new Date(result.teleburn.blockTime * 1000).toLocaleString()}
                        </dd>
                      </div>
                    )}
                    <div className="result-row">
                      <dt className="result-label">Memo</dt>
                      <dd className="break-all text-sm">{result.teleburn.memo}</dd>
                    </div>
                  </>
                )}
              </dl>
            </div>
          </div>
        )}

        <div className="mt-8 p-6 border border-terminal-text/20 bg-black/40 text-sm space-y-2">
          <h2 className="font-bold">How verification works</h2>
          <p>
            A memo on its own proves nothing, because anyone can write one. Kiln reports a teleburn
            only when a single successful transaction both destroyed this NFT and carried the memo
            that names the inscription.
          </p>
        </div>
      </div>

      <style jsx>{`
        .glow-text {
          text-shadow: 0 0 10px rgba(255, 0, 0, 0.8);
        }

        .terminal-window {
          background: rgba(0, 0, 0, 0.8);
          border: 1px solid var(--terminal-text);
          box-shadow: 0 0 30px rgba(255, 0, 0, 0.3);
          backdrop-filter: blur(10px);
        }

        .terminal-window-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 1rem;
          border-bottom: 1px solid rgba(255, 0, 0, 0.3);
          background: rgba(255, 0, 0, 0.05);
        }

        .status-banner {
          padding: 1.5rem;
          margin-bottom: 1rem;
          border: 1px solid rgba(255, 0, 0, 0.4);
        }

        .status-banner.teleburned {
          background: rgba(255, 100, 0, 0.12);
          border-color: rgba(255, 100, 0, 0.6);
        }

        .status-title {
          font-weight: bold;
          font-size: 1rem;
          margin-bottom: 0.25rem;
        }

        .result-grid {
          display: flex;
          flex-direction: column;
          gap: 0;
        }

        .result-row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 1rem;
          padding: 0.75rem 0;
          border-bottom: 1px solid rgba(255, 0, 0, 0.1);
        }

        .result-label {
          font-size: 0.75rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          min-width: 120px;
        }

        .terminal-button {
          background: transparent;
          border: 1px solid var(--terminal-text);
          color: var(--terminal-text);
          font-family: 'JetBrains Mono', monospace;
          font-size: 0.875rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          box-shadow: 0 0 10px rgba(255, 0, 0, 0.3);
          transition: all 0.2s;
          cursor: pointer;
        }

        .terminal-button:hover:not(:disabled) {
          background: var(--terminal-text);
          color: #000;
          box-shadow: 0 0 20px rgba(255, 0, 0, 0.6);
        }

        .terminal-button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        /* Mobile Responsive Styles */
        @media (max-width: 768px) {
          .result-row {
            flex-direction: column;
            align-items: flex-start;
            gap: 0.5rem;
          }

          .result-label {
            min-width: auto;
          }

        }
      `}</style>
    </main>
  );
}
