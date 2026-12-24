/** The documents under /docs. Only files of this repository become pages, and only when the site is built. */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Marked, Renderer, type Tokens } from 'marked';

export interface Doc {
  slug: string;
  /** Under public/, where the raw file keeps its own address. */
  file: string;
  title: string;
  summary: string;
  group: 'Using Kiln' | 'For developers';
}

export const DOCS: readonly Doc[] = [
  {
    slug: 'user-guide',
    file: 'docs/USER_GUIDE.md',
    title: 'User guide',
    summary: 'How to teleburn an NFT, step by step. Start here.',
    group: 'Using Kiln',
  },
  {
    slug: 'readme',
    file: 'README.md',
    title: 'About Kiln',
    summary: 'What Kiln does, which NFTs it can burn, and how to run it yourself.',
    group: 'Using Kiln',
  },
  {
    slug: 'teleburn-summary',
    file: 'docs/TELEBURN_SUMMARY.md',
    title: 'What is a teleburn?',
    summary: 'The protocol on one page.',
    group: 'Using Kiln',
  },
  {
    slug: 'teleburn-spec-v1-0',
    file: 'docs/TELEBURN_SPEC_v1.0.md',
    title: 'Teleburn protocol 1.0',
    summary: 'The memo, the transaction and how to verify them.',
    group: 'For developers',
  },
  {
    slug: 'inscription-metadata-spec',
    file: 'docs/INSCRIPTION_METADATA_SPEC.md',
    title: 'Inscription metadata',
    summary: 'How an inscription can point back to the NFT it replaces.',
    group: 'For developers',
  },
  {
    slug: 'api-reference',
    file: 'docs/API_REFERENCE.md',
    title: 'API reference',
    summary: "The endpoints behind Kiln's own pages.",
    group: 'For developers',
  },
  {
    slug: 'integration-guide',
    file: 'docs/INTEGRATION_GUIDE.md',
    title: 'Integration guide',
    summary: 'Write and verify teleburns in your own product.',
    group: 'For developers',
  },
];

export const REPOSITORY = 'https://github.com/fevra-dev/kiln';
const DOC_PATH = /^(?:\.?\/)?(?:public\/)?(?:docs\/)?([\w.-]+\.md)$/;
const SITE_PAGES = ['/', '/docs', '/teleburn', '/verify', '/history'];

export function docForPath(path: string): Doc | null {
  const name = DOC_PATH.exec(path)?.[1];
  if (name === undefined) return null;
  return DOCS.find(({ file }) => file.split('/').at(-1) === name) ?? null;
}

export async function renderDoc(doc: Doc): Promise<string> {
  const text = await readFile(join(process.cwd(), 'public', doc.file), 'utf8');
  const titles = new Marked().lexer(text).filter((t) => t.type === 'heading' && t.depth === 1);
  return new Marked({ renderer: createRenderer(titles.length > 1) }).parse(text);
}

/** A link that leads nowhere stops the build. */
function addressOf(href: string): string {
  if (/^(https:\/\/|mailto:|#)/.test(href)) return href;
  if (href === './LICENSE') return `${REPOSITORY}/blob/main/LICENSE`;
  if (href === './docs') return '/docs';
  if (SITE_PAGES.includes(href)) return href;
  const [path = '', section] = href.split('#');
  const doc = docForPath(path);
  if (doc === null) throw new Error(`a document links to "${href}", which is not a page`);
  return `/docs/${doc.slug}${section === undefined ? '' : `#${section}`}`;
}

/** Our documents may have several titles; a page has one, so everything after the first goes one level down. */
function createRenderer(hasManyTitles: boolean): Partial<Renderer> {
  const plain = new Renderer();
  const used = new Map<string, number>();
  let isFirst = true;

  const idFor = (words: string) => {
    const id = words
      .toLowerCase()
      .replace(/<[^>]*>|&[^;]+;|[^\p{L}\p{N}\s_-]/gu, '')
      .trim()
      .replace(/\s+/g, '-');
    const count = used.get(id) ?? 0;
    used.set(id, count + 1);
    return count === 0 ? id : `${id}-${count}`;
  };

  return {
    heading({ tokens, depth }: Tokens.Heading) {
      const words = (this as Renderer).parser.parseInline(tokens);
      const level = isFirst || !hasManyTitles ? depth : Math.min(depth + 1, 6);
      isFirst = false;
      return `<h${level} id="${idFor(words)}">${words}</h${level}>\n`;
    },
    link({ href, tokens }: Tokens.Link) {
      const words = (this as Renderer).parser.parseInline(tokens);
      if (words === '') return '';
      const address = addressOf(href);
      const newTab = address.startsWith('https:')
        ? ' target="_blank" rel="noopener noreferrer"'
        : '';
      return `<a href="${address.replace(/"/g, '%22')}"${newTab}>${words}</a>`;
    },
    image: () => '',
    html: () => '',
    table(token: Tokens.Table) {
      plain.parser = (this as Renderer).parser;
      return `<div class="doc-wide" tabindex="0">${plain.table(token)}</div>\n`;
    },
  };
}
