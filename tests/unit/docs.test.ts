import { DOCS, docForPath, renderDoc } from '@/lib/docs';

const PAGES = ['/', '/docs', '/teleburn', '/verify', '/history'];

describe('docForPath', () => {
  it.each([
    ['/docs/USER_GUIDE.md', 'user-guide'],
    ['./USER_GUIDE.md', 'user-guide'],
    ['./public/docs/TELEBURN_SPEC_v1.0.md', 'teleburn-spec-v1-0'],
    ['/README.md', 'readme'],
  ])('finds %s', (path, slug) => {
    expect(docForPath(path)?.slug).toBe(slug);
  });

  it.each([
    '/docs/../../.env.local',
    '/docs/../USER_GUIDE.md',
    'https://evil.com',
    'https://evil.com/docs/USER_GUIDE.md',
    '//evil.com/USER_GUIDE.md',
    '/docs/INSCRIPTION_METADATA_IMPLEMENTATION_GUIDE.md',
    'toString',
    '',
  ])('knows nothing of "%s"', (path) => {
    expect(docForPath(path)).toBeNull();
  });
});

it('lists seven documents, each at its own address', () => {
  expect(DOCS.map(({ slug }) => slug)).toEqual([
    'user-guide',
    'readme',
    'teleburn-summary',
    'teleburn-spec-v1-0',
    'inscription-metadata-spec',
    'api-reference',
    'integration-guide',
  ]);
});

describe.each(DOCS.map((doc) => [doc.slug, doc] as const))('%s', (_slug, doc) => {
  let html = '';
  beforeAll(async () => {
    html = await renderDoc(doc);
  });
  const all = (pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1] ?? '');

  it('has one h1, no pictures and no emoji', () => {
    expect(all(/<(h1)\b/g)).toHaveLength(1);
    expect(html).not.toMatch(/<img|<script/);
    expect(html).not.toMatch(/\p{Emoji_Presentation}|\uFE0F/u);
  });

  it('has different headings at different addresses, in unbroken order', () => {
    const ids = all(/<h\d id="([^"]+)"/g);
    expect(ids.length).toBeGreaterThan(3);
    expect(new Set(ids).size).toBe(ids.length);
    const levels = all(/<h(\d)/g).map(Number);
    levels.forEach((level, i) => {
      if (i > 0) expect(level).toBeLessThanOrEqual((levels[i - 1] ?? 0) + 1);
    });
  });

  it('links only to things that exist', () => {
    const links = all(/<a href="([^"]*)"/g);
    expect(links.length).toBeGreaterThan(0);
    const ids = all(/ id="([^"]+)"/g);
    const slugs = DOCS.map(({ slug }) => `/docs/${slug}`);
    const broken = links.filter((href) =>
      href.startsWith('#')
        ? !ids.includes(href.slice(1))
        : !/^(https:\/\/|mailto:)/.test(href) &&
          ![...PAGES, ...slugs].includes(href.split('#')[0] ?? ''),
    );
    expect(broken).toEqual([]);
  });
});

it('sends the licence link to GitHub, and calls the burn a move nowhere but in the published protocol', async () => {
  const pages = await Promise.all(
    DOCS.filter(({ slug }) => slug !== 'teleburn-spec-v1-0').map(renderDoc),
  );
  expect(pages.join('')).toContain('https://github.com/fevra-dev/kiln/blob/main/LICENSE');
  expect(pages.join('')).not.toMatch(/migrat|\bmoves? (your|a|an|the) (Solana )?NFT/i);
});
