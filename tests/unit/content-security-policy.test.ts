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

  it("loads pictures from Kiln, the inscription hosts and Helius's image server only", async () => {
    expect(await directive('img-src')).toBe(
      "'self' data: https://ordinals.com https://turbo.ordinalswallet.com https://cdn.helius-rpc.com",
    );
  });
});
