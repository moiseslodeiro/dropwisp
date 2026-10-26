export type E2EEKdf = {
  salt_b64: string;
  iterations: number;
};

export type E2EEEnc = {
  nonce_b64: string;
  ciphertext_b64: string;
};
