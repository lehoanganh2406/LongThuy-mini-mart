import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Docker: build ra server tự chứa (.next/standalone) — image nhỏ, không cần node_modules đầy đủ
  output: 'standalone',
  // Monorepo: truy vết dependency từ gốc repo
  outputFileTracingRoot: path.join(__dirname, '../../'),
};

export default nextConfig;
