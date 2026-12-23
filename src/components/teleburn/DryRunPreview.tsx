'use client';

/** Shows what the burn will do: the decoded transaction, its fee, and the simulation result. */

import { FC } from 'react';
import type { DryRunReport } from '@/lib/dry-run';

interface DryRunPreviewProps {
  report: DryRunReport;
  onDownloadReceipt: () => void;
}

export const DryRunPreview: FC<DryRunPreviewProps> = ({ report, onDownloadReceipt }) => {
  const passed = report.error === null;

  return (
    <div className="dry-run-preview space-y-6">
      <div className={`status-banner ${passed ? 'success' : 'error'}`} role="status">
        <div className="flex items-center gap-3">
          <div className="text-2xl">{passed ? '✓' : '✗'}</div>
          <div>
            <div className="font-bold text-lg">
              {passed ? 'READY TO TELEBURN' : 'THIS BURN WOULD FAIL'}
            </div>
            <div className="text-sm">
              {passed ? 'The simulated burn succeeded. Nothing has been signed.' : report.error}
            </div>
          </div>
        </div>
      </div>

      <div className="steps-box">
        <div className="font-bold text-sm mb-4 text-terminal-prompt">[ WHAT YOU WILL SIGN ]</div>
        <ol className="space-y-3 text-sm">
          {report.instructions.map((ix, i) => (
            <li key={i} className="break-all">
              <span className="font-bold">{ix.instructionName}</span>
              <span className="block text-xs detail-label">{ix.programName}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="summary-box">
        <div className="grid grid-cols-2 gap-4 text-center">
          <div>
            <div className="text-xs detail-label mb-1">Network fee</div>
            <div className="text-lg font-bold">{(report.feeLamports / 1e9).toFixed(6)} SOL</div>
          </div>
          <div>
            <div className="text-xs detail-label mb-1">Compute units</div>
            <div className="text-lg font-bold">{report.unitsConsumed.toLocaleString('en-US')}</div>
          </div>
        </div>
      </div>

      {report.logs.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer">Simulation logs ({report.logs.length} lines)</summary>
          <div className="logs-container mt-2">
            {report.logs.map((log, i) => (
              <div key={i} className="log-line">
                {log}
              </div>
            ))}
          </div>
        </details>
      )}

      <div className="flex justify-center">
        <button onClick={onDownloadReceipt} className="terminal-button-secondary px-6 py-2">
          DOWNLOAD DRY RUN RECEIPT
        </button>
      </div>

      <style jsx>{`
        .status-banner {
          padding: 1.5rem;
          border: 2px solid var(--terminal-text);
          background: rgba(0, 0, 0, 0.6);
          backdrop-filter: blur(5px);
        }

        .status-banner.success {
          border-color: var(--terminal-text);
          box-shadow: 0 0 20px rgba(255, 0, 0, 0.4);
        }

        .status-banner.error {
          border-color: rgba(200, 0, 0, 0.8);
          box-shadow: 0 0 20px rgba(200, 0, 0, 0.4);
        }

        .steps-box {
          padding: 1.5rem;
          border: 1px solid rgba(255, 0, 0, 0.3);
          background: rgba(0, 0, 0, 0.4);
        }

        .detail-label {
          opacity: 0.8;
        }

        .logs-container {
          font-family: 'JetBrains Mono', monospace;
          font-size: 0.75rem;
          background: rgba(0, 0, 0, 0.5);
          padding: 0.5rem;
          border-radius: 2px;
          max-height: 200px;
          overflow-y: auto;
        }

        .log-line {
          padding: 0.125rem 0;
          overflow-wrap: anywhere;
        }

        .summary-box {
          padding: 1.5rem;
          border: 1px solid var(--terminal-text);
          background: rgba(0, 0, 0, 0.6);
          box-shadow: 0 0 15px rgba(255, 0, 0, 0.3);
        }

        .terminal-button-secondary {
          background: transparent;
          border: 1px solid var(--terminal-text);
          color: var(--terminal-text);
          font-family: 'JetBrains Mono', monospace;
          font-size: 0.75rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          transition: all 0.2s;
          cursor: pointer;
        }

        .terminal-button-secondary:hover {
          background: rgba(255, 0, 0, 0.1);
          box-shadow: 0 0 10px rgba(255, 0, 0, 0.3);
        }
      `}</style>
    </div>
  );
};
