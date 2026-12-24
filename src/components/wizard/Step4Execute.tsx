'use client';

/** Step 4: build, check, sign and send the burn, then wait for the chain's answer. */

import { FC, useEffect, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { SendTransactionError, VersionedTransaction } from '@solana/web3.js';
import bs58 from 'bs58';
import { CopyButton } from '../ui/CopyButton';
import { BurnCelebration } from '../ui/BurnCelebration';
import { type BurnDisclosures, assertAsAccepted } from '@/lib/burn-disclosures';
import type { Choice } from '@/lib/burn-input';
import { checkBurnTransaction } from '@/lib/burn-tx-check';
import { confirmSignature } from '@/lib/confirm-signature';
import { KilnEventLogger } from '@/lib/event-logger';
import { clearPendingBurn, type PendingBurn } from '@/lib/pending-burn';
import { type BurnView, onBack as answerToBack } from '@/lib/send-burn';

interface Step4ExecuteProps {
  formData: Choice;
  /** Null for a burn found after a reload, which can only be checked, never sent again. */
  accepted: BurnDisclosures | null;
  pending: PendingBurn | null;
  onView: (view: BurnView | null) => void;
  onComplete: () => void;
  onBack: () => void;
}

type TxStatus =
  | 'pending'
  | 'signing'
  | 'broadcasting'
  | 'confirming'
  | 'success'
  | 'error'
  /** Sent, but the chain has not answered. It may still have burned the NFT. */
  | 'unknown';

interface TxState {
  status: TxStatus;
  signature?: string;
  error?: string;
}

function viewOf({ status, signature }: TxState): BurnView | null {
  switch (status) {
    case 'pending':
      return null;
    case 'signing':
      return 'waiting';
    case 'broadcasting':
    case 'confirming':
      return 'sending';
    case 'success':
      return 'confirmed';
    case 'error':
      return signature ? 'failed' : 'not-sent';
    case 'unknown':
      return 'unanswered';
  }
}

/** Solana refusing it means nothing was sent. A lost connection does not mean that. */
function wasRefused(error: unknown): boolean {
  return error instanceof SendTransactionError && !/already been processed/i.test(error.message);
}

export const Step4Execute: FC<Step4ExecuteProps> = ({
  formData,
  accepted,
  pending,
  onView,
  onComplete,
  onBack,
}) => {
  const { publicKey, signTransaction } = useWallet();
  const { connection } = useConnection();
  const [tx, setTx] = useState<TxState>(
    pending ? { status: 'unknown', signature: pending.signature } : { status: 'pending' },
  );
  const [showCelebration, setShowCelebration] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);

  const completed = tx.status === 'success';
  const executing = ['signing', 'broadcasting', 'confirming'].includes(tx.status);
  const canBurn = accepted !== null && (tx.status === 'pending' || tx.status === 'error');
  const view = viewOf(tx);
  const mayGoBack = view === null || answerToBack(view) === 'review';

  useEffect(() => onView(view), [view, onView]);

  const executeBurn = async () => {
    if (!accepted) return;
    if (!publicKey || !signTransaction) {
      setTx({ status: 'error', error: 'Connect your wallet first.' });
      return;
    }

    const burn = {
      mint: formData.mint,
      owner: publicKey.toBase58(),
      inscriptionId: formData.inscriptionId,
    };
    let signature: string | undefined;

    try {
      setTx({ status: 'signing' });
      KilnEventLogger.log('teleburn_started', burn);

      const response = await fetch('/api/tx/burn-memo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(burn),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);

      const unsigned = VersionedTransaction.deserialize(
        Uint8Array.from(atob(body.transaction), (char) => char.charCodeAt(0)),
      );
      checkBurnTransaction(unsigned, burn);
      assertAsAccepted(accepted, body);

      const signed = await signTransaction(unsigned);
      setTx({ status: 'broadcasting' });
      signature = bs58.encode(signed.signatures[0] ?? new Uint8Array());
      await connection.sendRawTransaction(signed.serialize(), { preflightCommitment: 'confirmed' });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'The burn could not be sent.';
      if (!signature || wasRefused(error)) {
        setTx({ status: 'error', error: reason });
        return;
      }
    }

    await waitForOutcome(signature);
  };

  const waitForOutcome = async (signature: string) => {
    setTx({ status: 'confirming', signature });
    const outcome = await confirmSignature(connection, signature);
    if (outcome === 'confirmed' || outcome === 'failed') clearPendingBurn();
    if (outcome === 'confirmed') {
      setTx({ status: 'success', signature });
      setShowCelebration(true);
      KilnEventLogger.log('teleburn_success', {
        mint: formData.mint,
        inscriptionId: formData.inscriptionId,
      });
    } else if (outcome === 'failed') {
      setTx({ status: 'error', signature, error: 'Solana rejected it. Your NFT was not burned.' });
    } else {
      setTx({ status: 'unknown', signature });
    }
  };

  const getStatusIcon = (status: TxStatus) => {
    switch (status) {
      case 'pending':
        return '○';
      case 'signing':
        return '◐';
      case 'broadcasting':
        return '◑';
      case 'confirming':
        return '◒';
      case 'success':
        return '✓';
      case 'error':
        return '✗';
      case 'unknown':
        return '?';
    }
  };

  const getStatusColor = (status: TxStatus) => {
    switch (status) {
      case 'success':
        return 'text-terminal-green';
      case 'error':
        return 'text-matrix-red';
      default:
        return 'text-terminal-text';
    }
  };

  return (
    <div className="step-execute space-y-6">
      {/* Terminal Header */}
      <div className="terminal-output mb-6">
        <div className="text-terminal-prompt mb-2">$ execute_teleburn_transactions</div>
        <div className="text-terminal-text text-sm mb-4">
          {canBurn && `> Ready to broadcast to Solana mainnet...`}
          {executing && `> Executing teleburn sequence...`}
          {completed && `> Teleburn complete! NFT permanently retired.`}
          <br />
          <span className="animate-terminal-blink">▊</span>
        </div>
      </div>

      {/* Warning Banner */}
      {canBurn && (
        <div className="warning-box">
          <div className="flex items-start gap-3">
            <div className="text-2xl">🚨</div>
            <div>
              <div className="font-bold mb-2">FINAL WARNING: IRREVERSIBLE ACTION</div>
              <div className="text-sm space-y-2">
                <p>You are about to permanently retire your Solana NFT. This action:</p>
                <ul className="list-disc list-inside">
                  <li>Cannot be undone or reversed</li>
                  <li>Will record proof on-chain permanently</li>
                  <li>Happens only if you approve it in your wallet</li>
                </ul>
                <p className="mt-3 font-bold">
                  Ensure you have verified the inscription and reviewed the dry run before
                  proceeding.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Status */}
      <div className="status-box">
        <div className="text-xs font-bold mb-4 text-terminal-prompt">[ TRANSACTION SEQUENCE ]</div>

        <div className={`tx-status ${tx.status}`} role="status">
          <div className="flex items-start gap-3">
            <div className={`status-icon ${getStatusColor(tx.status)}`}>
              {getStatusIcon(tx.status)}
            </div>
            <div>
              <div className="font-bold">BURN + MEMO</div>
              <div className="text-sm">
                {tx.status === 'pending' && 'Not started'}
                {tx.status === 'signing' && 'Waiting for your wallet...'}
                {tx.status === 'broadcasting' && 'Sending to Solana...'}
                {tx.status === 'confirming' && 'Sent. Waiting for confirmation...'}
                {tx.status === 'success' && 'Confirmed'}
                {tx.status === 'error' && tx.error}
                {tx.status === 'unknown' &&
                  "Sent, but Solana hasn't confirmed it yet. It may still go through. Check the transaction below before trying again."}
              </div>
            </div>
          </div>
          {tx.signature && (
            <div className="signature flex flex-wrap items-center gap-2">
              <span>Signature:</span>
              <CopyButton text={tx.signature} size="sm" />
              <a
                href={`https://orb.helius.dev/tx/${tx.signature}?tab=instructions`}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                View transaction →
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Success Message */}
      {completed && (
        <div className="success-box">
          <div className="text-center py-8">
            <div className="text-6xl mb-4 animate-pulse-red">✓</div>
            <div className="text-2xl font-bold mb-4">TELEBURN COMPLETE</div>
            <div className="text-sm mb-6 space-y-2">
              <p>Your Solana NFT has been permanently retired.</p>
              <p>Proof of burn recorded on-chain.</p>
              <p className="break-all">Bitcoin Ordinal inscription: {formData.inscriptionId}</p>
            </div>

            {/* Memo Display */}
            <div className="mb-6">
              <div className="memo-display-simple p-4 bg-black/50 border border-red-500/30 rounded">
                <div className="text-sm font-bold mb-2 text-red-400">TELEBURN MEMO (v1.0)</div>
                <code className="text-xs text-green-400 break-all">
                  teleburn:{formData.inscriptionId}
                </code>
              </div>
            </div>

            <div className="text-xs mb-4">Use the transaction link above to check it yourself.</div>
            <button onClick={onComplete} className="terminal-button px-8 py-3">
              ✓ CONTINUE
            </button>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex justify-between pt-6 border-t border-terminal-text/20">
        <button
          onClick={onBack}
          disabled={!mayGoBack}
          className="terminal-button-secondary px-6 py-2"
        >
          ← BACK
        </button>

        {tx.status === 'unknown' && tx.signature && (
          <button
            onClick={() => tx.signature && waitForOutcome(tx.signature)}
            className="terminal-button px-8 py-3"
          >
            CHECK AGAIN
          </button>
        )}

        {canBurn && (
          <button onClick={() => setShowConfirmModal(true)} className="terminal-button px-8 py-3">
            {tx.status === 'error' ? 'TRY AGAIN' : '⚡ EXECUTE TELEBURN'}
          </button>
        )}
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="modal-overlay">
          <div
            className="modal-content"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
          >
            <div className="modal-header">
              <div className="text-2xl">🔥</div>
              <h3 id="confirm-title" className="text-xl font-bold">
                CONFIRM TELEBURN
              </h3>
            </div>

            <div className="modal-body">
              <div className="confirm-details">
                <div className="detail-row">
                  <span>Mint:</span>
                  <CopyButton text={formData.mint} size="sm" />
                </div>
                <div className="detail-row">
                  <span>Inscription:</span>
                  <CopyButton text={formData.inscriptionId} size="sm" />
                </div>
              </div>

              <div className="confirm-warning">
                <p>
                  ⚠️ This action is <strong>IRREVERSIBLE</strong>.
                </p>
                <p>Your NFT will be permanently burned.</p>
              </div>

              <label className="confirm-checkbox">
                <input
                  type="checkbox"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                />
                <span>I understand this action cannot be undone</span>
              </label>
            </div>

            <div className="modal-actions">
              <button
                onClick={() => {
                  setShowConfirmModal(false);
                  setConfirmChecked(false);
                }}
                className="terminal-button-secondary px-6 py-2"
              >
                CANCEL
              </button>
              <button
                onClick={() => {
                  setShowConfirmModal(false);
                  setConfirmChecked(false);
                  executeBurn();
                }}
                disabled={!confirmChecked}
                className="terminal-button px-6 py-2"
              >
                🔥 CONFIRM BURN
              </button>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.9);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          padding: 1rem;
        }

        .modal-content {
          background: rgba(20, 0, 0, 0.98);
          border: 2px solid rgba(255, 0, 0, 0.6);
          max-width: 450px;
          width: 100%;
          box-shadow: 0 0 50px rgba(255, 0, 0, 0.4);
        }

        .modal-header {
          display: flex;
          align-items: center;
          gap: 1rem;
          padding: 1.5rem;
          border-bottom: 1px solid rgba(255, 0, 0, 0.3);
          background: rgba(255, 0, 0, 0.05);
        }

        .modal-body {
          padding: 1.5rem;
        }

        .confirm-details {
          background: rgba(0, 0, 0, 0.5);
          padding: 1rem;
          margin-bottom: 1rem;
          font-size: 0.875rem;
        }

        .detail-row {
          display: flex;
          flex-wrap: wrap;
          gap: 0.25rem 0.5rem;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 0.5rem;
        }

        .detail-row:last-child {
          margin-bottom: 0;
        }

        .confirm-warning {
          background: rgba(255, 100, 0, 0.1);
          border: 1px solid rgba(255, 100, 0, 0.3);
          padding: 1rem;
          margin-bottom: 1rem;
          text-align: center;
          font-size: 0.875rem;
        }

        .confirm-checkbox {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          cursor: pointer;
          padding: 0.75rem;
          background: rgba(0, 0, 0, 0.3);
          border: 1px solid rgba(255, 0, 0, 0.2);
        }

        .confirm-checkbox input {
          width: 1.25rem;
          height: 1.25rem;
          cursor: pointer;
        }

        .confirm-checkbox span {
          font-size: 0.875rem;
        }

        .modal-actions {
          display: flex;
          justify-content: space-between;
          padding: 1.5rem;
          border-top: 1px solid rgba(255, 0, 0, 0.3);
          gap: 1rem;
        }

        .warning-box, .status-box, .success-box {
          padding: 1.5rem;
          border: 1px solid rgba(255, 0, 0, 0.3);
          background: rgba(0, 0, 0, 0.6);
        }

        .warning-box {
          border-color: rgba(255, 100, 0, 0.5);
          box-shadow: 0 0 15px rgba(255, 100, 0, 0.2);
        }

        .success-box {
          border-color: var(--terminal-text);
          box-shadow: 0 0 30px rgba(255, 0, 0, 0.5);
          animation: pulse-success 2s infinite;
        }

        @keyframes pulse-success {
          0%, 100% {
            box-shadow: 0 0 30px rgba(255, 0, 0, 0.5);
          }
          50% {
            box-shadow: 0 0 50px rgba(255, 0, 0, 0.8);
          }
        }

        .tx-status {
          padding: 1rem;
          margin-bottom: 0.5rem;
          border: 1px solid rgba(255, 0, 0, 0.2);
          background: rgba(0, 0, 0, 0.4);
          transition: all 0.3s;
        }

        .tx-status.signing, .tx-status.broadcasting, .tx-status.confirming {
          border-color: rgba(255, 200, 0, 0.5);
          animation: pulse-border 1s infinite;
        }

        .tx-status.success {
          border-color: rgba(0, 255, 0, 0.5);
          background: rgba(0, 255, 0, 0.05);
        }

        .tx-status.error {
          border-color: rgba(200, 0, 0, 0.8);
          background: rgba(200, 0, 0, 0.1);
        }

        @keyframes pulse-border {
          0%, 100% {
            box-shadow: 0 0 10px rgba(255, 200, 0, 0.3);
          }
          50% {
            box-shadow: 0 0 20px rgba(255, 200, 0, 0.6);
          }
        }

        .status-icon {
          font-size: 1.5rem;
          font-weight: bold;
        }

        .signature {
          font-size: 0.75rem;
          margin-top: 0.5rem;
          padding: 0.5rem;
          background: rgba(0, 0, 0, 0.5);
          border-radius: 2px;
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

        .terminal-button-secondary:hover:not(:disabled) {
          border-color: var(--terminal-text);
          box-shadow: 0 0 10px rgba(255, 0, 0, 0.3);
        }

        .terminal-button-secondary:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .terminal-output {
          font-family: 'JetBrains Mono', monospace;
          line-height: 1.6;
        }
      `}</style>

      {/* Celebration Animation */}
      <BurnCelebration isActive={showCelebration} onComplete={() => setShowCelebration(false)} />
    </div>
  );
};
