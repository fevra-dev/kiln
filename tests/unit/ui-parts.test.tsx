/** @jest-environment jsdom */
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import HomePage from '@/app/page';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { ShortId } from '@/components/ui/ShortId';
import { TextLink } from '@/components/ui/TextLink';

const ADDRESS = '98HSabcdefghijkmnopqrstuvwxyzABCDEFGHJK2cQFg';

let container: HTMLElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function show(node: ReactNode) {
  act(() => root.render(node));
}

function find<E extends Element = HTMLElement>(selector: string): E {
  const element = container.querySelector<E>(selector);
  if (!element) throw new Error(`nothing matches ${selector}`);
  return element;
}

describe('Button', () => {
  function pressInForm(missing?: string) {
    const onClick = jest.fn();
    const onSubmit = jest.fn((event: Event) => event.preventDefault());
    show(
      <form>
        <Button type="submit" missing={missing} onClick={onClick}>
          Review
        </Button>
      </form>,
    );
    find('form').addEventListener('submit', onSubmit);
    act(() => find('button').click());
    return { onClick, onSubmit };
  }

  it('acts when nothing is missing', () => {
    const { onClick, onSubmit } = pressInForm();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(find('button').hasAttribute('aria-disabled')).toBe(false);
  });

  it('does nothing while something is missing, and says what', () => {
    const { onClick, onSubmit } = pressInForm('Choose an NFT first.');
    const button = find('button');
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    const description = document.getElementById(button.getAttribute('aria-describedby') ?? '');
    expect(description?.textContent).toBe('Choose an NFT first.');
  });
});

describe('TextLink', () => {
  it('opens another site in a new tab without giving it a handle on this one', () => {
    show(<TextLink href="https://ordinals.com/inscription/1">View on Bitcoin</TextLink>);
    expect(find('a').getAttribute('target')).toBe('_blank');
    expect(find('a').getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('opens our own pages in the same tab', () => {
    show(<TextLink href="/verify">Check an NFT</TextLink>);
    expect(find('a').getAttribute('href')).toBe('/verify');
    expect(find('a').hasAttribute('target')).toBe(false);
  });
});

describe('Field', () => {
  it('ties its label, hint and error to the input', () => {
    show(<Field id="nft" label="NFT" hint="Paste its address." error="That is not an address." />);
    const input = find<HTMLInputElement>('input');
    expect(input.labels?.[0]?.textContent).toBe('NFT');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const described = (input.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent);
    expect(described).toEqual(['Paste its address.', 'That is not an address.']);
  });

  it('is not invalid without an error', () => {
    show(<Field id="nft" label="NFT" />);
    expect(find('input').hasAttribute('aria-invalid')).toBe(false);
    expect(find('input').hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('ShortId', () => {
  function clipboard(writeText: jest.Mock) {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    return writeText;
  }

  it('shows eight characters at each end and copies all of it', async () => {
    const writeText = clipboard(jest.fn().mockResolvedValue(undefined));
    show(<ShortId value={ADDRESS} />);
    expect(find('[title]').textContent).toBe('98HSabcd…HJK2cQFg');
    expect(find('[title]').title).toBe(ADDRESS);
    await act(async () => find('button').click());
    expect(writeText).toHaveBeenCalledWith(ADDRESS);
    expect(find('button').textContent).toBe('Copied');
  });

  it('shows all of it when asked, or when shortening would hide nothing', () => {
    show(<ShortId value={ADDRESS} full />);
    expect(find('[title]').textContent).toBe(ADDRESS);
    show(<ShortId value="12345678901234567" />);
    expect(find('[title]').textContent).toBe('12345678901234567');
  });

  it('says so when copying is refused', async () => {
    clipboard(jest.fn().mockRejectedValue(new Error('denied')));
    show(<ShortId value={ADDRESS} />);
    await act(async () => find('button').click());
    expect(find('button').textContent).toBe('Could not copy');
  });
});

it('sends the whole landing page as HTML, without JavaScript', () => {
  container.innerHTML = renderToStaticMarkup(<HomePage />);
  expect(find('h1').textContent).toBe('Solana → Bitcoin');
  expect(container.textContent).toContain('Teleburn your NFT. Permissionless. Permanent.');
  const links = [...container.querySelectorAll('a')].map((a) => [
    a.textContent,
    a.getAttribute('href'),
  ]);
  expect(links).toEqual([
    ['ঌKiln', '/'],
    ['Docs', '/docs'],
    ['Start a teleburn', '/teleburn'],
    ['Check an NFT', '/verify'],
    ['My teleburns', '/history'],
  ]);
});
