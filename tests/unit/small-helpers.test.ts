import { withoutKeys } from '@/lib/api-guard';
import { confirmSignature } from '@/lib/confirm-signature';
import { displayText } from '@/lib/display-text';
import { explainFailure } from '@/lib/dry-run';
import { postJson } from '@/lib/post-json';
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

  describe('searching the whole history', () => {
    const search = { ...fast, searchHistory: true };

    it('asks Solana for it', async () => {
      const node = connection({ err: null, confirmationStatus: 'finalized' });
      expect(await confirmSignature(node, 's', search)).toBe('confirmed');
      expect(node.getSignatureStatuses).toHaveBeenCalledWith(['s'], {
        searchTransactionHistory: true,
      });
    });

    it('calls a transaction absent only when the last poll answered that', async () => {
      const early = { err: null, confirmationStatus: 'processed' };
      const down = new Error('down');
      expect(await confirmSignature(connection(null), 's', search)).toBe('absent');
      expect(await confirmSignature(connection(down, null), 's', search)).toBe('absent');
      expect(await confirmSignature(connection(down), 's', search)).toBe('unknown');
      expect(await confirmSignature(connection(null, down), 's', search)).toBe('unknown');
      expect(await confirmSignature(connection(null, early), 's', search)).toBe('unknown');
    });
  });
});

describe('postJson', () => {
  const PLAIN = "Kiln's server did not answer properly. Try again.";
  const answer = (body: string, status: number) => {
    global.fetch = jest.fn(async () => new Response(body, { status }));
  };

  it('returns the answer', async () => {
    answer('{"a":1}', 200);
    expect(await postJson('/api/x', { b: 2 })).toEqual({ a: 1 });
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/x',
      expect.objectContaining({ method: 'POST', body: '{"b":2}' }),
    );
  });

  it("passes on the server's own reason", async () => {
    answer('{"error":"x"}', 400);
    await expect(postJson('/api/x', {})).rejects.toThrow(/^x$/);
  });

  it.each([
    ['an HTML error page', '<html>Bad gateway</html>', 502],
    ['an HTML page that claims success', '<html></html>', 200],
    ['an error without a reason', '{}', 500],
    ['nothing useful', 'null', 200],
  ])('answers %s with a plain sentence', async (_label, body, status) => {
    answer(body, status);
    await expect(postJson('/api/x', {})).rejects.toThrow(PLAIN);
  });

  it('answers a lost connection with the same sentence', async () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(postJson('/api/x', {})).rejects.toThrow(PLAIN);
  });
});

it('displayText removes invisible and direction-changing characters', () => {
  expect(displayText('Mad\u202E Lad\u0000\u200Bs ')).toBe('Mad Lads');
  expect(displayText('\u200B')).toBeNull();
  for (const unseen of ['\u034F', '\uFE0F', '\u3164', '\u2800', '\u{E0100}']) {
    expect(displayText(`Mad${unseen} Lads`)).toBe('Mad Lads');
    expect(displayText(unseen)).toBeNull();
  }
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
