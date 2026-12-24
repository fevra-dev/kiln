import nextConfig from '../../next.config.js';

async function directive(name: string): Promise<string | undefined> {
  const rules = (await nextConfig.headers?.()) ?? [];
  const policy = rules
    .find(({ source }) => source === '/:path*')
    ?.headers.find(({ key }) => key === 'Content-Security-Policy')?.value;
  return policy
    ?.split('; ')
    .find((part) => part.startsWith(`${name} `))
    ?.slice(name.length + 1);
}

describe('Content-Security-Policy', () => {
  it('loads styles and fonts from Kiln only', async () => {
    expect(await directive('style-src')).toBe("'self' 'unsafe-inline'");
    expect(await directive('font-src')).toBe("'self'");
  });
});
