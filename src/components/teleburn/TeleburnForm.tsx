'use client';

/**
 * Teleburn Form Component
 *
 * User input form for teleburn parameters:
 * - Solana mint address
 * - Bitcoin inscription ID
 *
 * @description Main input form for teleburn wizard
 * @version 1.0
 */

import { FC, useState } from 'react';
import { isValidPublicKey } from '@/lib/request-schemas';
import { isValidInscriptionId } from '@/lib/teleburn';
import { useInscriptionPreflight } from '@/lib/hooks/useInscriptionPreflight';
import { InscriptionStatusRow } from '@/components/preflight/InscriptionStatusRow';

export interface TeleburnFormData {
  mint: string;
  inscriptionId: string;
}

interface TeleburnFormProps {
  onSubmit: (data: TeleburnFormData) => void;
  onBack?: () => void;
  initialData?: Partial<TeleburnFormData>;
}

/**
 * Teleburn Form Component
 *
 * Collects user input for teleburn parameters with validation.
 */
export const TeleburnForm: FC<TeleburnFormProps> = ({ onSubmit, onBack, initialData }) => {
  const [formData, setFormData] = useState<TeleburnFormData>({
    mint: initialData?.mint || '',
    inscriptionId: initialData?.inscriptionId || '',
  });

  const [errors, setErrors] = useState<Partial<Record<keyof TeleburnFormData, string>>>({});
  const [touched, setTouched] = useState<Partial<Record<keyof TeleburnFormData, boolean>>>({});

  const preflight = useInscriptionPreflight(formData.inscriptionId || null);
  const preflightBlocksSubmit =
    preflight.state === 'success' &&
    preflight.result !== null &&
    !preflight.result.exists &&
    preflight.result.reason === 'not_found';

  const handleChange = (field: keyof TeleburnFormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));

    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleBlur = (field: keyof TeleburnFormData) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    validateField(field, formData[field]);
  };

  const validateField = (field: keyof TeleburnFormData, value: string): boolean => {
    let error: string | undefined;

    switch (field) {
      case 'mint':
        if (!value) {
          error = 'Mint address is required';
        } else if (!isValidPublicKey(value)) {
          error = 'That is not a valid Solana address';
        }
        break;

      case 'inscriptionId':
        if (!value) {
          error = 'Inscription ID is required';
        } else if (!isValidInscriptionId(value)) {
          error = 'Invalid format. Expected: <64-hex-txid>i<number>';
        }
        break;
    }

    setErrors((prev) => ({ ...prev, [field]: error }));
    return !error;
  };

  const validateAll = (): boolean => {
    const fields: (keyof TeleburnFormData)[] = ['mint', 'inscriptionId'];
    const results = fields.map((field) => validateField(field, formData[field]));
    setTouched({ mint: true, inscriptionId: true });
    return results.every((r) => r);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (validateAll()) {
      onSubmit(formData);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="teleburn-form space-y-6">
      {/* Terminal Header */}
      <div className="terminal-output mb-6">
        <div className="text-terminal-text/70 text-sm mb-4">
          {`> Enter your Solana NFT and Bitcoin Ordinal details...`}
        </div>
      </div>

      {/* Form Fields */}
      <div className="space-y-6">
        {/* Mint Address */}
        <div className="form-field">
          <label htmlFor="mint" className="form-label">
            <span className="text-terminal-prompt">→</span> SOLANA NFT ADDRESS
          </label>
          <input
            id="mint"
            type="text"
            value={formData.mint}
            onChange={(e) => handleChange('mint', e.target.value.trim())}
            onBlur={() => handleBlur('mint')}
            className={`form-input ${touched.mint && errors.mint ? 'error' : ''}`}
            placeholder="e.g., 7xKXy9H8P3ZYQEXxf5..."
          />
          {touched.mint && errors.mint && <div className="form-error">🚨 {errors.mint}</div>}
          <div className="form-hint">The mint address, or the asset ID for a compressed NFT</div>
        </div>

        {/* Inscription ID */}
        <div className="form-field">
          <label htmlFor="inscriptionId" className="form-label">
            <span className="text-terminal-prompt">→</span> BITCOIN INSCRIPTION ID
          </label>
          <input
            id="inscriptionId"
            type="text"
            value={formData.inscriptionId}
            onChange={(e) => handleChange('inscriptionId', e.target.value.trim())}
            onBlur={() => handleBlur('inscriptionId')}
            className={`form-input ${touched.inscriptionId && errors.inscriptionId ? 'error' : ''}`}
            placeholder="e.g., abc123...def789i0"
          />
          {touched.inscriptionId && errors.inscriptionId && (
            <div className="form-error">🚨 {errors.inscriptionId}</div>
          )}
          {touched.inscriptionId && !errors.inscriptionId && (
            <InscriptionStatusRow
              state={preflight.state}
              result={preflight.result}
              error={preflight.error}
            />
          )}
          <div className="form-hint">Format: {'<64-hex-txid>i<index>'} (from ordinals.com)</div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex justify-between pt-6 border-t border-terminal-text/20">
        {onBack && (
          <button type="button" onClick={onBack} className="terminal-button-secondary px-6 py-2">
            ← BACK
          </button>
        )}
        <button
          type="submit"
          className="terminal-button px-8 py-3 ml-auto"
          disabled={preflightBlocksSubmit}
        >
          CONTINUE TO VERIFICATION
        </button>
        {preflightBlocksSubmit && (
          <div style={{ fontSize: 12, color: '#c0392b', marginTop: 4 }}>
            Inscription not found on Bitcoin — fix the ID before continuing.
          </div>
        )}
      </div>

      <style jsx>{`
        .form-field {
          margin-bottom: 1.5rem;
        }

        .form-label {
          display: block;
          margin-bottom: 0.5rem;
          font-size: 0.75rem;
          font-weight: bold;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--terminal-text);
        }

        .form-input, .form-select {
          width: 100%;
          padding: 0.75rem;
          background: rgba(0, 0, 0, 0.6);
          border: 1px solid rgba(255, 0, 0, 0.3);
          color: var(--terminal-text);
          font-family: 'JetBrains Mono', monospace;
          font-size: 0.875rem;
          transition: all 0.2s;
        }

        .form-input:focus, .form-select:focus {
          outline: none;
          border-color: var(--terminal-text);
          box-shadow: 0 0 10px rgba(255, 0, 0, 0.3);
        }

        .form-input.error {
          border-color: rgba(200, 0, 0, 0.8);
          box-shadow: 0 0 10px rgba(200, 0, 0, 0.3);
        }

        .form-error {
          margin-top: 0.5rem;
          font-size: 0.75rem;
          color: #ff3333;
        }

        .form-hint {
          margin-top: 0.5rem;
          font-size: 0.75rem;
          opacity: 0.6;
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
    </form>
  );
};
