import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

// Supabase PKCE needs secure randomness and SHA-256 on native Hermes.
if (Platform.OS !== 'web') {
  if (!globalThis.crypto) {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: {
      getRandomValues: Crypto.getRandomValues, randomUUID: Crypto.randomUUID,
    } });
  }
  if (!globalThis.crypto.subtle) {
    Object.defineProperty(globalThis.crypto, 'subtle', { configurable: true, value: {
      digest: (algorithm: string | { name: string }, data: BufferSource) => {
        const name = typeof algorithm === 'string' ? algorithm : algorithm.name;
        if (name.toUpperCase() !== 'SHA-256') throw new Error('unsupported_digest');
        return Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data);
      },
    } });
  }
}

