/**
 * Builds and simulates real burns on mainnet with the code that ships. Never signs or sends.
 * Run: pnpm simulate:burns [assetId…]   (SOLANA_RPC_URL must serve DAS; defaults to the public RPC)
 */
import { dryRunBurn } from '../src/lib/dry-run';
import { detectAssetKind } from '../src/lib/local-burn/detect';

const RPC = process.env['SOLANA_RPC_URL'] ?? 'https://api.mainnet-beta.solana.com';
const INSCRIPTION = '6fb976ab49dcec017f1e201e84395983204ae1a7c2abf7ced0a85d692e442799i0';
const SAMPLES = [
  '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg',
  'JEGrd3hGwAj9tLUjTERphJcRWBYeEvX3Gz4nBzSExib4',
  'RY7LfpDp5Q3sLRP4W7NWAq5aM3ApnheXt2sDQ7oYV5h',
  '2z254qVZKd5fj2g2JqfQVbJiGGhX2Brbj8EpL8FJMygP',
  '481tijyrNRCx7ZLKuGURQZkxjkM8bzJgxNgRA8U5KhKF',
  'JEKNV4n8cUtRG5fS84sVMqYJiuKzbVvnu3pAEWHZusr2',
  'JEKNVWWk5oPzAawWu1BKDS4s11PMvnQ9scDCvRa7eSuf',
  '14PD6xGcEZgQVoBnKf3SqhiFhcpVLd7G4FznVwTzA19y',
  '45ajCnCxYqhgwnE8uz5JHvE6qZKHrkZJSKLZ6ukfFF8x',
  'NLpiVTL4P9rpf3Z1acPGsfZP5VXU9JL24fh6oRWWYjy',
  'FGpMtNz7YJAvhVqENQ9TE4uKZhn5uAyD7E5PZpR3889J',
  'ZwiQt76Db158dMrHnfszEJBbZf7zk5v1umks6vVBFwZ',
  '3Q7VbBfJigVbrcWB7C3bWg9bXqZpTYmV9pLASKDBZ2GC',
  'D3rzCi6bCxJuBFpYmYeZ2QDn1mpDnLDSHpzRdCTrZRxd',
  'GdK1g89CDCo7jK44JJTSF1wDWxjA8knfZfSMaW29CWhb',
  'EjjW9ZeG9aWZNLyX6uo86bEcmmmyJrz8pZZRAXzybMc6',
  '2HF5KcaZUdVoUwn4fYyCFGSXDzeAudjrAd6eauQvafUy',
  'BtjK95fu66gdjYEbVJKbZkbG8xufYX4fUeLA1FN8NvkH',
  'EGR5nc1j8QaVvQRw5eru1x3dCnBVahmZatqfbxhfjUBs',
  'K1yhpStomtZPEQfQoJkcoMqWcTbigdJ7gyiQjSFeCuD',
  'BsBhXtJX29QDPypENqkAeY5H9TnWq9XqeKDY2Hu56ogn',
  'EzqdQyZL2Vys6A12WYW5m3ZHfGPvTbUjuC1Huhoczkn1',
  'mkxYSRbRabsZGwpiocQ7E6Zgh6RSetwLinU71shcj6g',
  'JEEjxagMHGQ8dpt9Yo9HAuSbBZ4682Ssh7yvCYJRcHD3',
  'JE5cBkBQjWvW8ztgqqG2DCdfPz3ub66mvmTvgWS2T6kq',
  'tiorehR1rLfeATZ96YoByUkvNFsBfUUSQWgSH2mizXL',
];

async function attempt(id: string): Promise<string> {
  for (let tries = 0; ; tries++) {
    try {
      const { asset } = await detectAssetKind(id, RPC);
      const burn = { mint: asset.id, owner: asset.ownership.owner, inscriptionId: INSCRIPTION };
      const report = await dryRunBurn(burn, RPC);
      const left = report.solanaInscriptions.map(
        (i) => `${i.standard}${i.locked ? ' (locked)' : ''}`,
      );
      const result = report.error ?? `OK, ${report.unitsConsumed} units`;
      const reprint = report.reprintableNumber ? `, frees #${report.reprintableNumber}` : '';
      return `${report.nftKind.padEnd(13)} ${result}${left.length ? `, leaves ${left}` : ''}${reprint}`;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/429/.test(message) || tries >= 5) return `refused       ${message}`;
      await new Promise((resolve) => setTimeout(resolve, 3_000));
    }
  }
}

async function main() {
  const ids = process.argv.slice(2);
  for (const id of ids.length > 0 ? ids : SAMPLES) console.log(id.padEnd(45), await attempt(id));
}
main();
