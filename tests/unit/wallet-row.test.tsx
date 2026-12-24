/** @jest-environment jsdom */

import {
  WalletConnectionError,
  WalletReadyState,
  WalletSignTransactionError,
} from '@solana/wallet-adapter-base';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { WalletProviders } from '@/components/wallet/WalletProviders';
import { WalletRow } from '@/components/wallet/WalletRow';

const ADDRESS = '9aK8B44zaXskqtYadaSBSqtrtp9yCiGndeDRmMzP7bBP';
const REFUSED = 'You closed the request or refused it. Nothing happened.';
const CHOSEN_BEFORE = 'walletName';

const mockWallet: {
  readyState: WalletReadyState;
  answer: 'accept' | 'refuse' | 'wait';
  asked: number;
  adapter?: { emit(event: 'error', error: Error): unknown };
} = { readyState: 'Installed' as WalletReadyState, answer: 'accept', asked: 0 };

jest.mock('@solana/wallet-adapter-phantom', () => {
  const { BaseWalletAdapter } = jest.requireActual('@solana/wallet-adapter-base');
  const { PublicKey } = jest.requireActual('@solana/web3.js');
  return {
    PhantomWalletAdapter: class extends BaseWalletAdapter {
      name = 'Phantom';
      url = 'https://phantom.app';
      icon = 'data:,';
      supportedTransactionVersions = null;
      connecting = false;
      publicKey: unknown = null;
      constructor() {
        super();
        mockWallet.adapter = this as never;
      }
      get readyState() {
        return mockWallet.readyState;
      }
      async connect() {
        if (this.publicKey) return;
        mockWallet.asked += 1;
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (mockWallet.answer === 'wait') await new Promise(() => undefined);
        if (mockWallet.answer === 'refuse') {
          const error = new WalletConnectionError('User rejected the request.', { code: 4001 });
          (this as never as { emit(e: string, x: unknown): void }).emit('error', error);
          throw error;
        }
        this.publicKey = new PublicKey(ADDRESS);
        (this as never as { emit(e: string, x: unknown): void }).emit('connect', this.publicKey);
      }
      async disconnect() {
        this.publicKey = null;
        (this as never as { emit(e: string): void }).emit('disconnect');
      }
    },
  };
});

let container: HTMLElement;
let root: Root;

async function openPage() {
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  await act(async () =>
    root.render(
      <WalletProviders>
        <WalletRow />
      </WalletProviders>,
    ),
  );
}

async function closePage() {
  await act(async () => root.unmount());
  container.remove();
}

async function press(name: string) {
  const button = [...container.querySelectorAll('button')].find((b) => b.textContent === name);
  if (!button) throw new Error(`no button "${name}" in: ${container.textContent}`);
  act(() => button.click());
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  Object.assign(mockWallet, { readyState: WalletReadyState.Installed, answer: 'accept', asked: 0 });
});

afterEach(closePage);

describe.each([WalletReadyState.Installed, WalletReadyState.Loadable])(
  'a wallet that is %s',
  (state) => {
    beforeEach(() => {
      mockWallet.readyState = state;
    });

    it('connects with one press, and disconnects', async () => {
      await openPage();
      await press('Phantom');
      expect(mockWallet.asked).toBe(1);
      expect(container.textContent).toContain('9aK8B44z…mMzP7bBP');
      await press('Disconnect');
      expect(container.textContent).toContain('Connect a wallet');
    });

    it('is not opened by a reload, and one press connects it again', async () => {
      await openPage();
      await press('Phantom');
      await closePage();
      expect(localStorage.getItem(CHOSEN_BEFORE)).toBe('"Phantom"');

      mockWallet.asked = 0;
      await openPage();
      expect(mockWallet.asked).toBe(0);
      expect(container.textContent).toContain('Connect a wallet');
      await press('Phantom');
      expect(mockWallet.asked).toBe(1);
      expect(container.textContent).toContain('Disconnect');
    });

    it('says so when the user refuses, and the next press clears it', async () => {
      mockWallet.answer = 'refuse';
      await openPage();
      await press('Phantom');
      expect(container.textContent).toContain(REFUSED);

      mockWallet.answer = 'wait';
      await press('Phantom');
      expect(container.textContent).not.toContain(REFUSED);
      expect(container.textContent).toContain('Waiting for your wallet…');
      expect(mockWallet.asked).toBe(2);
    });

    it('forgets a refusal once it has connected', async () => {
      mockWallet.answer = 'refuse';
      await openPage();
      await press('Phantom');
      mockWallet.answer = 'accept';
      await press('Phantom');
      await press('Disconnect');
      expect(container.textContent).not.toContain(REFUSED);
    });
  },
);

it('says how to continue when there is no wallet', async () => {
  mockWallet.readyState = WalletReadyState.NotDetected;
  await openPage();
  expect(container.textContent).toContain('No wallet found.');
  expect(container.querySelector('button')).toBeNull();
});

it('does not call a refused signature a connection problem', async () => {
  await openPage();
  await press('Phantom');
  await act(async () => {
    mockWallet.adapter?.emit('error', new WalletSignTransactionError('refused', { code: 4001 }));
  });
  await press('Disconnect');
  expect(container.textContent).not.toContain(REFUSED);
});
