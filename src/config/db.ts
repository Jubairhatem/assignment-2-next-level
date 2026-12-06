import { Pool, QueryResult, QueryResultRow } from 'pg';
import { env } from './env';

const isNeonHost = /\.neon\.tech/i.test(env.databaseUrl);
const needsSsl =
  isNeonHost ||
  env.nodeEnv === 'production' ||
  /sslmode=require/i.test(env.databaseUrl);

const configuredPoolMax = Number(process.env.PG_POOL_MAX ?? 10);
const poolMax =
  Number.isInteger(configuredPoolMax) && configuredPoolMax > 0
    ? configuredPoolMax
    : 10;

// Long-running Node servers use the pooled DATABASE_URL with the standard pg driver.
export const pool = new Pool({
  connectionString: env.databaseUrl,
  ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  max: poolMax,
  application_name: 'eventhive-api',
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});

export function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params as unknown[]);
}
