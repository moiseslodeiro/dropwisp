import { decryptWithExistingKey, deriveAesKey } from "../crypto/aesgcm";
import { base64ToBytes, bytesToBase64 } from "../crypto/base64";
import type { E2EEEnc, E2EEKdf } from "../crypto/types";

type WorkerRuntime = {
  onmessage: (event: MessageEvent<
    | { type: "decrypt-download"; payload: DecryptPayload }
    | { type: "decode-base64"; payload: { encoded_payload: string } }
  >) => Promise<void>;
  postMessage: (message: unknown) => void;
};

const workerScope = self as unknown as WorkerRuntime;

type DecryptPayload = {
  password: string;
  download_id: string;
  kdf: E2EEKdf;
  enc: E2EEEnc;
  file_name_enc: E2EEEnc;
  delete_token_enc?: E2EEEnc | null;
};

workerScope.onmessage = async (event) => {
  try {
    if (event.data.type === "decrypt-download") {
      workerScope.postMessage({ type: "progress", progress: 20 });

      const { password, download_id, kdf, enc, file_name_enc, delete_token_enc } = event.data.payload;
      const key = await deriveAesKey(password, base64ToBytes(kdf.salt_b64), kdf.iterations);
      const plainBytes = await decryptWithExistingKey(key, enc);

      workerScope.postMessage({ type: "progress", progress: 70 });

      const fileNameBytes = await decryptWithExistingKey(key, file_name_enc);
      const fileName = new TextDecoder().decode(fileNameBytes) || `${download_id}.bin`;

      let deleteToken: string | null = null;
      if (delete_token_enc) {
        try {
          const deleteTokenBytes = await decryptWithExistingKey(key, delete_token_enc);
          deleteToken = new TextDecoder().decode(deleteTokenBytes);
        } catch {
          // The file itself is still valid; only single-use cleanup is skipped.
          deleteToken = null;
        }
      }

      workerScope.postMessage({ type: "progress", progress: 95 });

      workerScope.postMessage({
        type: "done",
        payload: {
          encoded_payload: bytesToBase64(plainBytes),
          file_name: fileName,
          delete_token: deleteToken
        }
      });
      return;
    }

    if (event.data.type === "decode-base64") {
      workerScope.postMessage({ type: "progress", progress: 30 });
      const bytes = base64ToBytes(event.data.payload.encoded_payload);
      workerScope.postMessage({ type: "progress", progress: 90 });
      workerScope.postMessage({
        type: "done",
        payload: {
          file_bytes: bytes.buffer
        }
      });
      return;
    }
  } catch {
    workerScope.postMessage({
      type: "error",
      message: "Could not process secure download payload."
    });
  }
};
