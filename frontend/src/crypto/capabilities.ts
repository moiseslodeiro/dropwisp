export function isClientSideEncryptionAvailable(): boolean {
  if (typeof globalThis.crypto === "undefined") {
    return false;
  }

  const subtle = globalThis.crypto.subtle;
  if (typeof subtle !== "object" || subtle === null) {
    return false;
  }

  return (
    typeof globalThis.crypto.getRandomValues === "function" &&
    typeof subtle.importKey === "function" &&
    typeof subtle.deriveKey === "function" &&
    typeof subtle.encrypt === "function" &&
    typeof subtle.decrypt === "function"
  );
}
