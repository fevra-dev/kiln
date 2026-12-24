'use client';

/**
 * Step 3: Dry Run Preview
 *
 * Third step of teleburn wizard - execute dry run simulation.
 * Shows complete transaction preview before execution.
 * User can download receipt and review all details.
 *
 * @description Dry run simulation step with preview
 * @version 0.1.1
 */

import { FC, useState, useEffect, useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { TeleburnFormData } from '../teleburn/TeleburnForm';
import { DryRunPreview } from '../teleburn/DryRunPreview';
import type { BurnDisclosures } from '@/lib/burn-disclosures';
import type { DryRunReport } from '@/lib/dry-run';
import { SimulationSkeleton } from '../ui/Skeleton';
import { useInscriptionPreflight } from '@/lib/hooks/useInscriptionPreflight';
import { InscriptionPanel } from '@/components/preflight/InscriptionPanel';
import { ReissueNotice } from '@/components/preflight/ReissueNotice';
import { ReprintNotice } from '@/components/preflight/ReprintNotice';
import { SolanaInscriptionNotice } from '@/components/preflight/SolanaInscriptionNotice';

interface Step3PreviewProps {
  formData: TeleburnFormData;
  onComplete: (accepted: BurnDisclosures) => void;
  onBack: () => void;
}

/**
 * Step 3: Dry Run Preview
 *
 * Executes dry run simulation and displays results.
 */
export const Step3Preview: FC<Step3PreviewProps> = ({ formData, onComplete, onBack }) => {
  const { publicKey } = useWallet();
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<DryRunReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const preflight = useInscriptionPreflight(formData.inscriptionId);
  const [inscriptionAcknowledged, setInscriptionAcknowledged] = useState(false);
  const [leftoverAcknowledged, setLeftoverAcknowledged] = useState(false);
  const leavesData = report !== null && report.solanaInscriptions.length > 0;
  const [reprintAcknowledged, setReprintAcknowledged] = useState(false);
  const reprintable = report?.reprintableNumber ?? null;
  const [reissueAcknowledged, setReissueAcknowledged] = useState(false);
  const reissuableBy = report?.reissuableBy ?? null;
  const canProceed =
    inscriptionAcknowledged &&
    (!leavesData || leftoverAcknowledged) &&
    (reprintable === null || reprintAcknowledged) &&
    (reissuableBy === null || reissueAcknowledged);

  const executeDryRun = useCallback(async () => {
    if (!publicKey) {
      setError('Wallet not connected');
      return;
    }

    setLoading(true);
    setError(null);
    setReport(null);
    setLeftoverAcknowledged(false);
    setReprintAcknowledged(false);
    setReissueAcknowledged(false);

    try {
      const response = await fetch('/api/tx/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          owner: publicKey.toBase58(),
          mint: formData.mint,
          inscriptionId: formData.inscriptionId,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The dry run could not finish.');
      setReport(data.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute dry run');
    } finally {
      setLoading(false);
    }
  }, [publicKey, formData.mint, formData.inscriptionId]);

  useEffect(() => {
    executeDryRun();
  }, [executeDryRun]);

  const handleDownloadReceipt = () => {
    if (!report) return;

    const receipt = { mode: 'dry-run', ...report };

    // Create and download file
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teleburn-rehearsal-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="step-preview space-y-6">
      {/* Terminal Header */}
      <div className="terminal-output mb-6">
        <div className="text-terminal-prompt mb-2">$ execute_dry_run_simulation</div>
        <div className="text-terminal-text text-sm mb-4">
          {`> Building transactions...`}
          <br />
          {`> Simulating on-chain...`}
          <br />
          {`> Computing fees...`}
          <br />
          <span className="animate-terminal-blink">▊</span>
        </div>
      </div>

      {/* Loading State - Skeleton */}
      {loading && (
        <div className="loading-state">
          <div className="loading-header mb-4">
            <div className="flex items-center gap-3">
              <div className="spinner"></div>
              <div>
                <div className="font-bold text-sm">SIMULATING TRANSACTION...</div>
                <div className="text-xs">Building and validating on-chain</div>
              </div>
            </div>
          </div>
          <SimulationSkeleton />
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="error-box">
          <div className="flex items-start gap-3">
            <div className="text-2xl">✗</div>
            <div className="flex-1">
              <div className="font-bold mb-2 text-matrix-red">SIMULATION FAILED</div>
              <div className="text-sm mb-4">{error}</div>
              <button onClick={executeDryRun} className="terminal-button-secondary px-6 py-2">
                🔄 RETRY SIMULATION
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success State - Show Report */}
      {report && (
        <>
          <InscriptionPanel
            state={preflight.state}
            result={preflight.result}
            error={preflight.error}
            onAcknowledgedChange={setInscriptionAcknowledged}
            onRetry={preflight.refetch}
          />

          {/* NFT identity row — shows compression badge when applicable */}
          <div className="text-sm break-all">
            <div className="text-lg font-bold">{report.nftName ?? 'Unnamed NFT'}</div>
            <span className="text-xs">{report.mint}</span>
            {report.nftKind === 'cnft' && (
              <span
                title="Stored as a Merkle tree leaf — same teleburn protocol, same on-chain memo, same verification."
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '2px 8px',
                  marginLeft: 8,
                  fontSize: 11,
                  border: '1px solid currentColor',
                  borderRadius: 12,
                }}
              >
                🌳 Compressed NFT
              </span>
            )}
          </div>

          {leavesData && (
            <SolanaInscriptionNotice
              inscriptions={report.solanaInscriptions}
              onAcknowledgedChange={setLeftoverAcknowledged}
            />
          )}

          {reprintable !== null && (
            <ReprintNotice
              editionNumber={reprintable}
              onAcknowledgedChange={setReprintAcknowledged}
            />
          )}

          {reissuableBy !== null && (
            <ReissueNotice issuer={reissuableBy} onAcknowledgedChange={setReissueAcknowledged} />
          )}

          <DryRunPreview report={report} onDownloadReceipt={handleDownloadReceipt} />

          {/* Action Buttons */}
          <div className="flex justify-between pt-6 border-t border-terminal-text/20">
            <button onClick={onBack} className="terminal-button-secondary px-6 py-2">
              ← BACK
            </button>

            {report.error === null ? (
              <button
                onClick={() => onComplete(report)}
                disabled={!canProceed}
                className="terminal-button px-8 py-3"
                style={{
                  opacity: canProceed ? 1 : 0.5,
                  cursor: canProceed ? 'pointer' : 'not-allowed',
                }}
                title={canProceed ? '' : 'Complete the confirmations above before proceeding'}
              >
                ⚡ PROCEED TO EXECUTION →
              </button>
            ) : (
              <div className="text-right">
                <button onClick={onBack} className="terminal-button-secondary px-6 py-2">
                  EDIT PARAMETERS
                </button>
              </div>
            )}
          </div>
        </>
      )}

      <style jsx>{`
        .loading-box, .error-box {
          padding: 2rem;
          border: 1px solid rgba(255, 0, 0, 0.3);
          background: rgba(0, 0, 0, 0.6);
        }

        .error-box {
          border-color: rgba(200, 0, 0, 0.8);
          box-shadow: 0 0 20px rgba(200, 0, 0, 0.3);
        }

        .spinner {
          width: 2rem;
          height: 2rem;
          border: 3px solid rgba(255, 0, 0, 0.3);
          border-top-color: var(--terminal-text);
          border-radius: 50%;
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          to { transform: rotate(360deg); }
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

        .terminal-button:hover {
          background: var(--terminal-text);
          color: #000;
          box-shadow: 0 0 20px rgba(255, 0, 0, 0.6);
        }

        .terminal-button-secondary {
          background: transparent;
          border: 1px solid rgba(255, 0, 0, 0.5);
          color: var(--terminal-text);
          font-family: 'JetBrains Mono', monospace;
          font-size: 0.75rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          transition: all 0.2s;
          cursor: pointer;
        }

        .terminal-button-secondary:hover {
          border-color: var(--terminal-text);
          box-shadow: 0 0 10px rgba(255, 0, 0, 0.3);
        }

        .terminal-output {
          font-family: 'JetBrains Mono', monospace;
          line-height: 1.6;
        }
      `}</style>
    </div>
  );
};
