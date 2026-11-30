/** Fully static export: the game talks straight to Supabase, so the site can be hosted on any static host. */
const nextConfig = { output: 'export', images: { unoptimized: true }, trailingSlash: true, reactStrictMode: true };
export default nextConfig;
