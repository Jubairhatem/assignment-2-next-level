import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config();

async function main(): Promise<void> {
  // Use Neon's direct (unpooled) connection for DDL when available.
  const unpooledUrl = process.env.DATABASE_URL_UNPOOLED;
  const databaseUrl = unpooledUrl ?? process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not set.');
  }

  console.log(
    `Applying schema using the ${unpooledUrl ? 'unpooled' : 'pooled'} connection.`,
  );

  const schemaPath = path.join(__dirname, '..', 'sql', 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');

  const needsSsl =
    /\.neon\.tech/i.test(databaseUrl) ||
    process.env.NODE_ENV === 'production' ||
    /sslmode=require/i.test(databaseUrl);

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });

  try {
    await pool.query(schema);
    console.log('Database schema applied successfully.');
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Migration failed:', error);
  process.exit(1);
});
