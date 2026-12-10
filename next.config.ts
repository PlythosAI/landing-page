import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  async redirects() {
    // The old contact form lived at /contact; links to it now land on the Contact row.
    return [{ source: "/contact", destination: "/#contact", permanent: false }];
  },
};

export default nextConfig;
