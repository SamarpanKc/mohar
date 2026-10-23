import type { Config } from 'drizzle-kit';

// Local SQLite schema for the device. Generate migrations with:
//   npx drizzle-kit generate
export default {
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'sqlite',
  driver: 'expo',
} satisfies Config;
