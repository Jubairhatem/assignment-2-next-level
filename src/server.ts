import app from './app';
import { env } from './config/env';
import { pool } from './config/db';

const server = app.listen(env.port, () => {
  console.log(`EventHive API listening on port ${env.port} (${env.nodeEnv})`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received. Shutting down gracefully...`);

  server.close(async (error) => {
    if (error) {
      console.error('Error while closing HTTP server:', error);
    }
    try {
      await pool.end();
    } finally {
      process.exit(error ? 1 : 0);
    }
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
