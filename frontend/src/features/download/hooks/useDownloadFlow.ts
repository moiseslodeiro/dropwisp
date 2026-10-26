import { useState } from "preact/hooks";
import { decodeBase64PayloadInWorker, requestDownload } from "../../../api/client";

type UseDownloadFlowArgs = {
  downloadId: string;
};

export function useDownloadFlow({ downloadId }: UseDownloadFlowArgs) {
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isPasswordLocked, setIsPasswordLocked] = useState(false);
  const [downloadProgressMessage, setDownloadProgressMessage] = useState("");

  // Downloads accept any non-empty password so links created before the
  // 8-character upload policy remain accessible.
  const hasPassword = password.trim().length > 0;
  const credentialInputStateClass = hasPassword || !submitted ? "" : "input-error";

  async function onSubmit(event: Event) {
    event.preventDefault();
    if (isPasswordLocked) {
      return;
    }

    setSubmitted(true);
    if (!hasPassword) {
      setErrorMessage("Password is required.");
      return;
    }

    try {
      setIsDownloading(true);
      setErrorMessage("");
      setDownloadProgressMessage("Requesting secure payload...");
      const response = await requestDownload(
        { downloadId, password },
        {
          onDecryptProgress: (progressPercent) => {
            setDownloadProgressMessage(`Decrypting in browser... ${progressPercent}%`);
          }
        }
      );

      setDownloadProgressMessage("Decoding file payload...");
      const payload = await decodeBase64PayloadInWorker(response.encoded_payload, (progressPercent) => {
        setDownloadProgressMessage(`Decoding file payload... ${progressPercent}%`);
      });

      setDownloadProgressMessage("Preparing browser download...");
      const payloadBytes = new Uint8Array(payload);
      const blob = new Blob([payloadBytes.buffer], { type: response.content_type || "application/octet-stream" });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = response.file_name || `${downloadId}.bin`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(blobUrl);

      setErrorMessage("");
      setSuccessMessage(`Local decrypt successful for ${response.file_name}. Expires at ${response.expires_at}.`);
      setIsPasswordLocked(true);
    } catch (error) {
      setSuccessMessage("");
      setErrorMessage((error as Error).message);
    } finally {
      setDownloadProgressMessage("");
      setIsDownloading(false);
    }
  }

  function onPasswordInput(event: Event) {
    setPassword((event.target as HTMLInputElement).value);
    setErrorMessage("");
  }

  return {
    password,
    errorMessage,
    successMessage,
    submitted,
    isDownloading,
    isPasswordLocked,
    downloadProgressMessage,
    hasPassword,
    credentialInputStateClass,
    onPasswordInput,
    onSubmit
  };
}
