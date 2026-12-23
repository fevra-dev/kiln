import { withoutKeys } from '@/lib/api-guard';
import { confirmSignature } from '@/lib/confirm-signature';
import { displayText } from '@/lib/display-text';
import { explainFailure } from '@/lib/dry-run';
import { buildTeleburnMemo, parseAnyTeleburnMemo } from '@/lib/teleburn';
import { INSCRIPTION } from '../helpers';

describe('explainFailure', () => {
  it('names the common reasons and never hides an unknown one', () => {
    expect(explainFailure(null)).toBeNull();
    expect(explainFailure('InsufficientFundsForFee')).toMatch(/enough SOL/);
    expect(explainFailure({ InstructionError: [2, { Custom: 155 }] })).toMatch(/locked/);
    expect(explainFailure({ InstructionError: [2, { Custom: 6001 }] })).toMatch(/again/);
    expect(explainFailure({ InstructionError: [2, 'Odd'] })).toContain('Odd');
  });
});

describe('confirmSignature', () => {
  const connection = (...answers: unknown[]) =>
    ({
      getSignatureStatuses: jest.fn(async () => {
        const answer = answers.length > 1 ? answers.shift() : answers[0];
        if (answer instanceof Error) throw answer;
        return { value: [answer] };
      }),
    }) as unknown as Parameters<typeof confirmSignature>[0];
  const fast = { timeoutMs: 40, intervalMs: 5 };

  it('keeps asking through failed polls until the chain answers', async () => {
    const flaky = connection(new Error('503'), null, {
      err: null,
      confirmationStatus: 'confirmed',
    });
    expect(await confirmSignature(flaky, 's', { intervalMs: 5 })).toBe('confirmed');
    const failed = { err: {}, confirmationStatus: 'confirmed' };
    expect(await confirmSignature(connection(failed), 's', fast)).toBe('failed');
  });

  it('does not trust an error until the chain has confirmed it', async () => {
    const early = { err: {}, confirmationStatus: 'processed' };
    expect(await confirmSignature(connection(early), 's', fast)).toBe('unknown');
    const landed = { err: null, confirmationStatus: 'confirmed' };
    expect(await confirmSignature(connection(early, landed), 's', { intervalMs: 5 })).toBe(
      'confirmed',
    );
  });

  it('never reports silence as failure', async () => {
    expect(await confirmSignature(connection(null), 's', fast)).toBe('unknown');
    expect(await confirmSignature(connection(new Error('down')), 's', fast)).toBe('unknown');
  });
});

it('displayText removes invisible and direction-changing characters', () => {
  expect(displayText('Mad\u202E Lad\u0000\u200Bs ')).toBe('Mad Lads');
  expect(displayText('\u200B')).toBeNull();
  expect(displayText(undefined)).toBeNull();
  expect(displayText('x'.repeat(500))).toHaveLength(80);
});

it('withoutKeys hides API keys', () => {
  expect(withoutKeys('https://a.test/?api-key=abc-123&x=1')).toBe(
    'https://a.test/?api-key=[redacted]&x=1',
  );
});

describe('teleburn memo', () => {
  it('writes v1 and reads every format ever written', () => {
    expect(parseAnyTeleburnMemo(buildTeleburnMemo(INSCRIPTION)).format).toBe('v1');
    expect(parseAnyTeleburnMemo(`kiln:${INSCRIPTION}`).format).toBe('legacy-prefix');
    const json = JSON.stringify({ standard: 'Kiln', inscription: { id: INSCRIPTION } });
    expect(parseAnyTeleburnMemo(json).format).toBe('legacy-json');
  });

  it.each(['', 'teleburn:', `teleburn:${INSCRIPTION} `, `x${INSCRIPTION}`, '{}'])(
    'rejects %p',
    (memo) => expect(() => parseAnyTeleburnMemo(memo)).toThrow(),
  );
});
