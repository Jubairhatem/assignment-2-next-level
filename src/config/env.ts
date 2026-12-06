import dotenv from 'dotenv';

dotenv.config();

function requireEnv(key: string): string {
  const value = process.env[key];
  if (value === undefined || value.trim() === '') {
    throw new Error(`Environment variable ${key} is required but was not provided.`);
  }
  return value;
}

const parsedPort = Number(process.env.PORT ?? 5000);
if (!Number.isInteger(parsedPort) || parsedPort <= 0 || parsedPort > 65535) {
  throw new Error('Environment variable PORT must be a valid positive integer.');
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parsedPort,
  // Neon provides a pooled URL for application traffic.
  databaseUrl: requireEnv('DATABASE_URL'),
  // Direct URL (no pooler) used for migrations/DDL when available.
  databaseUrlUnpooled: process.env.DATABASE_URL_UNPOOLED,
  neonBranch: process.env.NEON_BRANCH,
  jwtSecret: requireEnv('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
} as const;
