/** Google Sheets data must never be statically cached at build time. */
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
} as const;
