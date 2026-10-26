import { encryptWithExistingKey, encryptWithKdf, generateDeleteToken, sha256Hex } from "../crypto/aesgcm";
import { utf8Bytes } from "../crypto/bytes";
import type { E2EEEnc } from "../crypto/types";

type EncryptUploadPayload = {
  password: string;
  file_name: string;
  file_bytes: ArrayBuffer;
  delete_when_downloaded: boolean;
};

self.onmessage = async (event: MessageEvent<{ type: string; payload: EncryptUploadPayload }>) => {
  if (event.data?.type !== "encrypt-upload") {
    return;
  }

  try {
    const { password, file_name, file_bytes, delete_when_downloaded } = event.data.payload;

    self.postMessage({ type: "progress", progress: 20 });

    const payloadBytes = new Uint8Array(file_bytes);
    const encryptedPayload = await encryptWithKdf(password, payloadBytes);

    self.postMessage({ type: "progress", progress: 70 });

    const encryptedFileName = await encryptWithExistingKey(encryptedPayload.key, utf8Bytes(file_name || "unnamed.bin"));

    let deleteTokenHash: string | undefined;
    let deleteTokenEnc: E2EEEnc | undefined;

    if (delete_when_downloaded) {
      const deleteToken = generateDeleteToken();
      deleteTokenHash = await sha256Hex(deleteToken);
      deleteTokenEnc = await encryptWithExistingKey(encryptedPayload.key, utf8Bytes(deleteToken));
    }

    self.postMessage({ type: "progress", progress: 95 });

    self.postMessage({
      type: "done",
      payload: {
        kdf: encryptedPayload.kdf,
        enc: encryptedPayload.enc,
        file_name_enc: encryptedFileName,
        delete_token_hash: deleteTokenHash,
        delete_token_enc: deleteTokenEnc
      }
    });
  } catch {
    self.postMessage({
      type: "error",
      message: "Could not encrypt file in browser."
    });
  }
};
