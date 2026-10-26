export function bytesToBase64(input: Uint8Array): string {
  let binary = "";
  for (const byte of input) {
    binary += String.fromCodePoint(byte);
  }
  return btoa(binary);
}

export function base64ToBytes(input: string): Uint8Array {
  const binary = atob(input);
  const output = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    output[index] = binary.codePointAt(index) ?? 0;
  }
  return output;
}
