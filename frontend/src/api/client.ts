import {
  decryptWithExistingKey,
  deriveAesKey,
  encryptWithExistingKey,
  encryptWithKdf,
  generateDeleteToken,
  sha256Hex
} from "../crypto/aesgcm";
import { base64ToBytes, bytesToBase64 } from "../crypto/base64";
import { utf8Bytes } from "../crypto/bytes";
import { isClientSideEncryptionAvailable } from "../crypto/capabilities";
import type { E2EEEnc, E2EEKdf } from "../crypto/types";

type ApiErrorPayload = {
  error?: {
    code?: string;
    message?: string;
  };
};

const SAFE_ERROR_MESSAGES: Record<string, string> = {
  password_required: "Password is required.",
  password_too_short: "Password must contain at least 8 characters.",
  password_invalid: "Password is incorrect.",
  invalid_credentials: "Link is invalid, expired, or the password is incorrect.",
  link_not_found_or_expired: "This link is missing or has expired.",
  file_required: "Please choose a file before uploading.",
  file_too_large: "File is too large for this service.",
  request_too_large: "File is too large for this service.",
  retention_invalid: "Retention value is invalid.",
  rate_limit_exceeded: "Too many requests. Please wait a minute and try again.",
  invalid_payload: "Request payload is invalid.",
  manifest_invalid: "Stored file metadata is invalid or corrupted.",
  file_type_not_allowed: "This file type is not allowed for security reasons."
};

type CreateUploadInput = {
  fileName: string;
  retentionMinutes: number;
  password: string;
};

type CreateUploadResponse = {
  upload_id: string;
  short_url: string;
  chunk_strategy: string;
};

type DownloadRequestInput = {
  downloadId: string;
  password: string;
};

type DownloadProgressOptions = {
  onDecryptProgress?: (progressPercent: number) => void;
  onDecodeProgress?: (progressPercent: number) => void;
};

type DownloadRequestResponse = {
  download_id: string;
  encoded_payload: string;
  content_type: string;
  file_name: string;
  expires_at: string;
};

type WorkerProgressMessage = {
  type: "progress";
  progress: number;
};

type EncryptedUploadPayload = {
  kdf: E2EEKdf;
  enc: E2EEEnc;
  file_name_enc: E2EEEnc;
  delete_token_hash?: string;
  delete_token_enc?: E2EEEnc;
};

type WorkerDoneMessage = {
  type: "done";
  payload: EncryptedUploadPayload;
};

type WorkerErrorMessage = {
  type: "error";
  message: string;
};

type WorkerMessage = WorkerProgressMessage | WorkerDoneMessage | WorkerErrorMessage;

type DownloadDecryptWorkerDoneMessage = {
  type: "done";
  payload: {
    encoded_payload: string;
    file_name: string;
    delete_token: string | null;
  };
};

type DownloadDecodeWorkerDoneMessage = {
  type: "done";
  payload: {
    file_bytes: ArrayBuffer;
  };
};

type DownloadWorkerProgressMessage = {
  type: "progress";
  progress: number;
};

type DownloadWorkerErrorMessage = {
  type: "error";
  message: string;
};

type DownloadWorkerMessage =
  | DownloadWorkerProgressMessage
  | DownloadDecryptWorkerDoneMessage
  | DownloadDecodeWorkerDoneMessage
  | DownloadWorkerErrorMessage;

type E2EEDownloadResponse = {
  download_id: string;
  content_type: string;
  expires_at: string;
  kdf: E2EEKdf;
  enc: E2EEEnc;
  file_name_enc: E2EEEnc;
  delete_token_enc?: E2EEEnc | null;
};

export type EncryptionMode = "client" | "server";

type LocalUploadInput = {
  file: File;
  retentionMinutes: number;
  password: string;
  deleteWhenDownloaded: boolean;
  encryptionMode: EncryptionMode;
  onProgress?: (progressPercent: number) => void;
};

export const API_BASE: string = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";

export type UploadConfig = {
  minRetentionMinutes: number;
  maxRetentionMinutes: number;
  maxFileSizeMb: number;
};

const DEFAULT_UPLOAD_CONFIG: UploadConfig = {
  minRetentionMinutes: 1,
  maxRetentionMinutes: 24 * 60,
  maxFileSizeMb: 50
};

type UploadConfigResponse = {
  min_retention_minutes?: number;
  max_retention_minutes?: number;
  max_file_size_mb?: number;
};

export async function fetchUploadConfig(): Promise<UploadConfig> {
  try {
    const response = await fetch(`${API_BASE}/v1/config`);
    if (!response.ok) {
      return DEFAULT_UPLOAD_CONFIG;
    }

    const payload = (await response.json()) as UploadConfigResponse | null;
    const minRetentionMinutes = Number(payload?.min_retention_minutes);
    const maxRetentionMinutes = Number(payload?.max_retention_minutes);
    const maxFileSizeMb = Number(payload?.max_file_size_mb);

    if (
      !Number.isInteger(minRetentionMinutes) ||
      !Number.isInteger(maxRetentionMinutes) ||
      !Number.isInteger(maxFileSizeMb) ||
      minRetentionMinutes < 1 ||
      maxRetentionMinutes < minRetentionMinutes ||
      maxFileSizeMb < 1
    ) {
      return DEFAULT_UPLOAD_CONFIG;
    }

    return { minRetentionMinutes, maxRetentionMinutes, maxFileSizeMb };
  } catch {
    return DEFAULT_UPLOAD_CONFIG;
  }
}

async function encryptClientUploadInWorker(input: {
  fileBytes: Uint8Array;
  fileName: string;
  password: string;
  deleteWhenDownloaded: boolean;
  onProgress?: (progressPercent: number) => void;
}): Promise<EncryptedUploadPayload> {
  const encryptFallback = async (): Promise<EncryptedUploadPayload> => {
    input.onProgress?.(20);
    const encryptedPayload = await encryptWithKdf(input.password, input.fileBytes);
    input.onProgress?.(70);
    const encryptedFileName = await encryptWithExistingKey(encryptedPayload.key, utf8Bytes(input.fileName || "unnamed.bin"));

    let deleteTokenHash: string | undefined;
    let deleteTokenEnc: E2EEEnc | undefined;
    if (input.deleteWhenDownloaded) {
      const deleteToken = generateDeleteToken();
      deleteTokenHash = await sha256Hex(deleteToken);
      deleteTokenEnc = await encryptWithExistingKey(encryptedPayload.key, utf8Bytes(deleteToken));
    }

    input.onProgress?.(95);
    return {
      kdf: encryptedPayload.kdf,
      enc: encryptedPayload.enc,
      file_name_enc: encryptedFileName,
      delete_token_hash: deleteTokenHash,
      delete_token_enc: deleteTokenEnc
    };
  };

  if (typeof Worker === "undefined") {
    return await encryptFallback();
  }

  return await new Promise((resolve, reject) => {
    let worker: Worker;

    try {
      worker = new Worker(new URL("../workers/e2ee-upload.worker.ts", import.meta.url), { type: "module" });
    } catch {
      void (async () => {
        try {
          resolve(await encryptFallback());
        } catch {
          reject(new Error("Could not encrypt file in browser."));
        }
      })();
      return;
    }

    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data;

      if (message.type === "progress") {
        input.onProgress?.(message.progress);
        return;
      }

      if (message.type === "done") {
        resolve(message.payload);
        worker.terminate();
        return;
      }

      reject(new Error(message.message));
      worker.terminate();
    };

    worker.onerror = () => {
      reject(new Error("Encryption worker failed."));
      worker.terminate();
    };

    worker.postMessage({
      type: "encrypt-upload",
      payload: {
        password: input.password,
        file_name: input.fileName,
        file_bytes: input.fileBytes.buffer,
        delete_when_downloaded: input.deleteWhenDownloaded
      }
    });
  });
}

async function decryptDownloadInWorker(input: {
  password: string;
  payload: E2EEDownloadResponse;
  onProgress?: (progressPercent: number) => void;
}): Promise<{ encoded_payload: string; file_name: string; delete_token: string | null }> {
  const decryptFallback = async () => {
    const key = await deriveAesKey(
      input.password,
      base64ToBytes(input.payload.kdf.salt_b64),
      input.payload.kdf.iterations
    );
    const plainBytes = await decryptWithExistingKey(key, input.payload.enc);
    const fileNameBytes = await decryptWithExistingKey(key, input.payload.file_name_enc);
    const fileName = new TextDecoder().decode(fileNameBytes) || `${input.payload.download_id}.bin`;

    let deleteToken: string | null = null;
    if (input.payload.delete_token_enc) {
      try {
        deleteToken = new TextDecoder().decode(
          await decryptWithExistingKey(key, input.payload.delete_token_enc)
        );
      } catch {
        // The file itself is still valid; only single-use cleanup is skipped.
        deleteToken = null;
      }
    }

    return {
      encoded_payload: bytesToBase64(plainBytes),
      file_name: fileName,
      delete_token: deleteToken
    };
  };

  if (typeof Worker === "undefined") {
    return await decryptFallback();
  }

  return await new Promise((resolve, reject) => {
    let worker: Worker;

    try {
      worker = new Worker(new URL("../workers/e2ee-download.worker.ts", import.meta.url), { type: "module" });
    } catch {
      void (async () => {
        try {
          resolve(await decryptFallback());
        } catch {
          reject(new Error("Could not process secure download."));
        }
      })();
      return;
    }

    worker.onmessage = (event: MessageEvent<DownloadWorkerMessage>) => {
      const message = event.data;

      if ("progress" in message) {
        input.onProgress?.(message.progress);
        return;
      }

      if (message.type === "done" && "encoded_payload" in message.payload) {
        resolve(message.payload);
        worker.terminate();
        return;
      }

      if (message.type === "error") {
        reject(new Error(message.message));
      } else {
        reject(new Error("Could not process secure download."));
      }
      worker.terminate();
    };

    worker.onerror = () => {
      reject(new Error("Could not process secure download."));
      worker.terminate();
    };

    worker.postMessage({
      type: "decrypt-download",
      payload: {
        password: input.password,
        download_id: input.payload.download_id,
        kdf: input.payload.kdf,
        enc: input.payload.enc,
        file_name_enc: input.payload.file_name_enc,
        delete_token_enc: input.payload.delete_token_enc
      }
    });
  });
}

export async function decodeBase64PayloadInWorker(
  encodedPayload: string,
  onProgress?: (progressPercent: number) => void
): Promise<Uint8Array> {
  if (typeof Worker === "undefined") {
    return base64ToBytes(encodedPayload);
  }

  return await new Promise((resolve, reject) => {
    let worker: Worker;

    try {
      worker = new Worker(new URL("../workers/e2ee-download.worker.ts", import.meta.url), { type: "module" });
    } catch {
      resolve(base64ToBytes(encodedPayload));
      return;
    }

    worker.onmessage = (event: MessageEvent<DownloadWorkerMessage>) => {
      const message = event.data;

      if ("progress" in message) {
        onProgress?.(message.progress);
        return;
      }

      if (message.type === "done" && "file_bytes" in message.payload) {
        resolve(new Uint8Array(message.payload.file_bytes));
        worker.terminate();
        return;
      }

      if (message.type === "error") {
        reject(new Error(message.message));
      } else {
        reject(new Error("Could not decode download payload."));
      }
      worker.terminate();
    };

    worker.onerror = () => {
      reject(new Error("Could not decode download payload."));
      worker.terminate();
    };

    worker.postMessage({
      type: "decode-base64",
      payload: {
        encoded_payload: encodedPayload
      }
    });
  });
}

async function parseError(response: Response): Promise<Error> {
  const fallback = response.status >= 500
    ? "Service is temporarily unavailable. Please try again later."
    : "Request could not be completed. Please review your input and try again.";

  try {
    const payload = (await response.json()) as ApiErrorPayload;
    const code = payload.error?.code || "";
    return new Error(SAFE_ERROR_MESSAGES[code] || fallback);
  } catch {
    return new Error(fallback);
  }
}

export async function createUpload(input: CreateUploadInput): Promise<CreateUploadResponse> {
  const response = await fetch(`${API_BASE}/v1/uploads`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  return (await response.json()) as CreateUploadResponse;
}

export async function requestDownload(
  input: DownloadRequestInput,
  options: DownloadProgressOptions = {}
): Promise<DownloadRequestResponse> {
  // Try client-side E2EE first (no password sent to server).
  const e2eeResponse = await fetch(`${API_BASE}/v1/e2ee/downloads/${input.downloadId}`, {
    method: "POST"
  });

  if (e2eeResponse.ok) {
    const payload = (await e2eeResponse.json()) as E2EEDownloadResponse;
    try {
      const decrypted = await decryptDownloadInWorker({
        password: input.password,
        payload,
        onProgress: options.onDecryptProgress
      });

      if (payload.delete_token_enc && decrypted.delete_token) {
        void fetch(`${API_BASE}/v1/e2ee/downloads/${input.downloadId}/complete`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ delete_token: decrypted.delete_token })
        });
      }

      return {
        download_id: payload.download_id,
        encoded_payload: decrypted.encoded_payload,
        content_type: payload.content_type,
        file_name: decrypted.file_name,
        expires_at: payload.expires_at
      };
    } catch {
      throw new Error("Password is incorrect or payload is corrupted.");
    }
  }

  // 404 from the E2EE endpoint can mean either "not found" or "server-side encrypted".
  // Fall back to the classic server-side endpoint so the download page works for both modes.
  if (e2eeResponse.status === 404) {
    const classicResponse = await fetch(`${API_BASE}/v1/downloads/${input.downloadId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: input.password })
    });

    if (!classicResponse.ok) {
      throw await parseError(classicResponse);
    }

    return (await classicResponse.json()) as DownloadRequestResponse;
  }

  throw await parseError(e2eeResponse);
}

async function uploadServerSide(input: LocalUploadInput): Promise<CreateUploadResponse> {
  return new Promise<CreateUploadResponse>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${API_BASE}/v1/poc/uploads`);
    request.responseType = "json";

    const formData = new FormData();
    formData.append("upload_file", input.file, input.file.name || "unnamed.bin");
    formData.append("password", input.password);
    formData.append("retention_minutes", String(input.retentionMinutes));
    formData.append("delete_when_downloaded", String(input.deleteWhenDownloaded));
    formData.append("file_name", input.file.name || "unnamed.bin");

    request.upload.onprogress = (event) => {
      if (!event.lengthComputable || !input.onProgress) {
        return;
      }
      const progressPercent = Math.round((event.loaded / event.total) * 100);
      input.onProgress(progressPercent);
    };

    request.onerror = () => {
      reject(new Error("Upload failed due to a network error."));
    };

    request.onload = () => {
      const parsed = request.response as CreateUploadResponse | ApiErrorPayload | null;
      if (request.status < 200 || request.status >= 300) {
        const fallback = `Request failed with status ${request.status}`;
        const message = (parsed as ApiErrorPayload | null)?.error?.message || fallback;
        reject(new Error(message));
        return;
      }
      if (!parsed || typeof parsed !== "object") {
        reject(new Error("Upload succeeded but server returned an invalid payload."));
        return;
      }
      resolve(parsed as CreateUploadResponse);
    };

    request.send(formData);
  });
}

export async function uploadLocalPoc(input: LocalUploadInput): Promise<CreateUploadResponse> {
  if (input.encryptionMode === "server") {
    return uploadServerSide(input);
  }

  if (!isClientSideEncryptionAvailable()) {
    throw new Error("Client-side encryption is not available on this device. Use server-side encryption.");
  }

  input.onProgress?.(5);
  const plainBytes = new Uint8Array(await input.file.arrayBuffer());
  const encryptedPayload = await encryptClientUploadInWorker({
    fileBytes: plainBytes,
    fileName: input.file.name || "unnamed.bin",
    password: input.password,
    deleteWhenDownloaded: input.deleteWhenDownloaded,
    onProgress: (progressPercent) => {
      // Reserve first 5% for preparation before worker starts reporting.
      const scaled = Math.min(99, Math.max(6, progressPercent));
      input.onProgress?.(scaled);
    }
  });

  return await new Promise<CreateUploadResponse>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${API_BASE}/v1/e2ee/uploads`);
    request.responseType = "json";
    request.setRequestHeader("Content-Type", "application/json");

    request.upload.onprogress = (event) => {
      if (!event.lengthComputable || !input.onProgress) {
        return;
      }
      const networkProgress = Math.round((event.loaded / event.total) * 75);
      const progressPercent = Math.min(99, 25 + networkProgress);
      input.onProgress(progressPercent);
    };

    request.onerror = () => {
      reject(new Error("Upload failed due to a network error."));
    };

    request.onload = () => {
      const parsed = request.response as CreateUploadResponse | ApiErrorPayload | null;
      if (request.status < 200 || request.status >= 300) {
        const fallback = `Request failed with status ${request.status}`;
        const message = (parsed as ApiErrorPayload | null)?.error?.message || fallback;
        reject(new Error(message));
        return;
      }

      if (!parsed || typeof parsed !== "object") {
        reject(new Error("Upload succeeded but server returned an invalid payload."));
        return;
      }

      resolve(parsed as CreateUploadResponse);
    };

    const requestBody: Record<string, unknown> = {
      retention_minutes: input.retentionMinutes,
      content_type: input.file.type || "application/octet-stream",
      delete_when_downloaded: input.deleteWhenDownloaded,
      kdf: encryptedPayload.kdf,
      enc: encryptedPayload.enc,
      file_name_enc: encryptedPayload.file_name_enc
    };

    if (encryptedPayload.delete_token_hash && encryptedPayload.delete_token_enc) {
      requestBody.delete_token_hash = encryptedPayload.delete_token_hash;
      requestBody.delete_token_enc = encryptedPayload.delete_token_enc;
    }

    request.send(JSON.stringify(requestBody));
  });
}
