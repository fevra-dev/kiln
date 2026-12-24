/** @jest-environment jsdom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ChooseStep } from '@/components/burn/ChooseStep';
import { INSCRIPTION } from '../helpers';

const ART = `https://ord-lb.ordinalswallet.com/content/${INSCRIPTION}`;
let mockResult: object | null;

jest.mock('@solana/wallet-adapter-react', () => ({ useWallet: () => ({ publicKey: null }) }));
jest.mock('@/components/wallet/WalletRow', () => ({ WalletRow: () => null }));
jest.mock('@/lib/hooks/useInscriptionPreflight', () => ({
  useInscriptionPreflight: () => ({ state: 'success', result: mockResult, error: null }),
}));

let container: HTMLElement;
let root: Root;

const show = (inscriptionId: string) =>
  act(async () =>
    root.render(
      <ChooseStep
        choice={{ mint: '', inscriptionId }}
        onChange={() => undefined}
        onReview={() => undefined}
      />,
    ),
  );
const art = () => container.querySelector('img')?.src;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockResult = {
    exists: true,
    inscriptionId: INSCRIPTION,
    contentType: 'image/png',
    contentUrl: ART,
    contentLength: 793,
    confirmations: 10,
  };
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

it('shows the art of the inscription that was found', async () => {
  await show(INSCRIPTION);
  expect(art()).toBe(ART);
});

it('never shows the art of an earlier inscription', async () => {
  await show(INSCRIPTION.replace(/^./, INSCRIPTION.startsWith('0') ? '1' : '0'));
  expect(art()).toBeUndefined();
});

it('shows nothing for an inscription that does not exist', async () => {
  mockResult = { exists: false, inscriptionId: INSCRIPTION, reason: 'not_found' };
  await show(INSCRIPTION);
  expect(art()).toBeUndefined();
});
