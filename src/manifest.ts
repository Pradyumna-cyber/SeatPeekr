/** Source-of-truth metadata for tooling; Chrome consumes public/manifest.json. */
export const manifest = {
  manifest_version: 3,
  name: 'SeatPeekr',
  version: '0.1.0',
  description: 'Explore a live 3D theatre and preview the screen from your selected cinema seat.',
} as const;
