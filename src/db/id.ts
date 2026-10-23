/**
 * UUIDs are made on the device (AGENTS.md). expo-crypto is required lazily so
 * drizzle-kit can load the schema in Node without the Expo runtime.
 */
export function newId(): string {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { randomUUID } = require('expo-crypto') as typeof import('expo-crypto');
  return randomUUID();
}
