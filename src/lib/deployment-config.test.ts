import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dockerfile = readFileSync('Dockerfile', 'utf8');
const compose = readFileSync('docker-compose.yml', 'utf8');
const dockerignore = readFileSync('.dockerignore', 'utf8');
const envExample = readFileSync('.env.local.example', 'utf8');
const nextConfig = readFileSync('next.config.ts', 'utf8');

describe('production deployment contract', () => {
  it('builds standalone output and runs a non-root production Node process', () => {
    expect(dockerfile).toContain('FROM node:20-alpine');
    expect(nextConfig).toContain('output: "standalone"');
    expect(dockerfile).toContain('USER nextjs');
    expect(dockerfile).toContain('ENV NODE_ENV=production');
    expect(dockerfile).toContain('CMD ["node", "server.js"]');
    expect(dockerfile).toContain('NEXT_PUBLIC_SUPABASE_URL');
    expect(dockerfile).toContain('required at build time');
  });

  it('requires shared Redis and probes dependency-aware health with restart recovery', () => {
    expect(compose).toMatch(/REDIS_URL:\s*\$\{REDIS_URL:\?/);
    expect(compose).toContain('restart: unless-stopped');
    expect(compose).toContain('/api/health');
    expect(compose).toContain('stop_grace_period: 30s');
    expect(envExample).toContain('REDIS_URL=rediss://');
  });

  it('keeps local environment files out of the build context', () => {
    expect(dockerignore).toMatch(/^\.env\*/m);
    expect(dockerignore).toMatch(/^!\.env\.local\.example$/m);
  });
});
