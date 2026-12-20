/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { externalDir: true },
  output: "export", // fully static site: Amplify just serves ./out
};
export default nextConfig;
