import { bytesToBase64, base64ToBytes } from "./base64";
import { randomBytes, toArrayBuffer, utf8Bytes } from "./bytes";
import type { E2EEEnc, E2EEKdf } from "./types";

export const E2EE_KDF_ITERATIONS = 600000;
const E2EE_SALT_BYTES = 16;
const E2EE_NONCE_BYTES = 12;
const DELETE_TOKEN_BYTES = 32;

export async function deriveAesKey(password: string, saltBytes: Uint8Array, iterations: number): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey("raw", toArrayBuffer(utf8Bytes(password)), "PBKDF2", false, ["deriveKey"]);
  return await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: toArrayBuffer(saltBytes),
      iterations,
      hash: "SHA-256"
    },
    keyMaterial,
    {
      name: "AES-GCM",
      length: 256
    },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptWithKdf(password: string, plainBytes: Uint8Array): Promise<{ kdf: E2EEKdf; enc: E2EEEnc; key: CryptoKey }> {
  const saltBytes = randomBytes(E2EE_SALT_BYTES);
  const key = await deriveAesKey(password, saltBytes, E2EE_KDF_ITERATIONS);
  const nonceBytes = randomBytes(E2EE_NONCE_BYTES);
  const cipherBuffer = await crypto.subtle.encrypt({ name: "AES-GCM", iv: toArrayBuffer(nonceBytes) }, key, toArrayBuffer(plainBytes));

  return {
    kdf: {
      salt_b64: bytesToBase64(saltBytes),
      iterations: E2EE_KDF_ITERATIONS
    },
    enc: {
      nonce_b64: bytesToBase64(nonceBytes),
      ciphertext_b64: bytesToBase64(new Uint8Array(cipherBuffer))
    },
    key
  };
}

export async function encryptWithExistingKey(key: CryptoKey, plainBytes: Uint8Array): Promise<E2EEEnc> {
  const nonceBytes = randomBytes(E2EE_NONCE_BYTES);
  const cipherBuffer = await crypto.subtle.encrypt({ name: "AES-GCM", iv: toArrayBuffer(nonceBytes) }, key, toArrayBuffer(plainBytes));
  return {
    nonce_b64: bytesToBase64(nonceBytes),
    ciphertext_b64: bytesToBase64(new Uint8Array(cipherBuffer))
  };
}

export async function decryptWithExistingKey(key: CryptoKey, enc: E2EEEnc): Promise<Uint8Array> {
  const nonceBytes = base64ToBytes(enc.nonce_b64);
  const cipherBytes = base64ToBytes(enc.ciphertext_b64);
  const plainBuffer = await crypto.subtle.decrypt({ name: "AES-GCM", iv: toArrayBuffer(nonceBytes) }, key, toArrayBuffer(cipherBytes));
  return new Uint8Array(plainBuffer);
}

export async function decryptBytes(password: string, kdf: E2EEKdf, enc: E2EEEnc): Promise<Uint8Array> {
  const key = await deriveAesKey(password, base64ToBytes(kdf.salt_b64), kdf.iterations);
  return await decryptWithExistingKey(key, enc);
}

export function generateDeleteToken(): string {
  return bytesToBase64(randomBytes(DELETE_TOKEN_BYTES));
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", toArrayBuffer(utf8Bytes(value)));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
