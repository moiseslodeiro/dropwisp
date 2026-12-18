import { useEffect, useMemo, useState } from "preact/hooks";
import { API_BASE, fetchUploadConfig, uploadLocalPoc, type EncryptionMode, type UploadConfig } from "../../../api/client";
import { isClientSideEncryptionAvailable } from "../../../crypto/capabilities";

const MIN_PASSWORD_LENGTH = 8;
const DEFAULT_UPLOAD_CONFIG: UploadConfig = {
  minRetentionMinutes: 1,
  maxRetentionMinutes: 24 * 60,
  maxFileSizeMb: 50
};
const DEFAULT_DELETE_WHEN_DOWNLOADED = true;

const DANGEROUS_EXTENSIONS = new Set([
  "exe", "bat", "cmd", "com", "scr", "msi", "dmg", "app", "deb", "rpm",
  "sh", "bash", "ksh", "csh", "run", "bin", "vbs", "vbe", "js", "jse",
  "wsf", "wsh", "msh", "msh1", "msh2", "mshxml", "msh1xml", "msh2xml",
  "ps1", "ps2", "psc1", "psc2", "jar"
]);

export type UploadState = "idle" | "uploading" | "success" | "error";
export type ServerStatus = "checking" | "online" | "offline";

export function useUploadFlow() {
  const [retentionMinutes, setRetentionMinutes] = useState<number>(60);
  const [uploadConfig, setUploadConfig] = useState<UploadConfig>(DEFAULT_UPLOAD_CONFIG);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [password, setPassword] = useState<string>("");
  const [deleteWhenDownloaded, setDeleteWhenDownloaded] = useState<boolean>(DEFAULT_DELETE_WHEN_DOWNLOADED);
  const clientEncryptionAvailable = useMemo(() => isClientSideEncryptionAvailable(), []);
  const [encryptionMode, setEncryptionModeState] = useState<EncryptionMode>(() =>
    clientEncryptionAvailable ? "client" : "server"
  );
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [fileError, setFileError] = useState<string>("");
  const [uploadedUrl, setUploadedUrl] = useState<string>("");
  const [copyStatusMessage, setCopyStatusMessage] = useState<string>("");
  const [uploadState, setUploadState] = useState<UploadState>("idle");
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [serverStatus, setServerStatus] = useState<ServerStatus>("checking");
  const [fileInputResetKey, setFileInputResetKey] = useState<number>(0);

  const minRetentionMinutes = uploadConfig.minRetentionMinutes;
  const maxRetentionMinutes = uploadConfig.maxRetentionMinutes;
  const maxFileSize = uploadConfig.maxFileSizeMb;
  const isValidRetention = retentionMinutes >= minRetentionMinutes && retentionMinutes <= maxRetentionMinutes;
  const hasMinPassword = password.trim().length >= MIN_PASSWORD_LENGTH;
  const selectedName = selectedFile?.name ?? "";
  const isServerDown = serverStatus === "offline";
  const isInteractionLocked = uploadState === "uploading" || uploadState === "success" || isServerDown;
  const canSubmit = isValidRetention && hasMinPassword && selectedFile !== null && !isInteractionLocked;

  const humanRetention = useMemo(() => {
    if (retentionMinutes < 60) {
      return `${retentionMinutes} minutes`;
    }
    const hours = retentionMinutes / 60;
    return `${hours.toFixed(Number.isInteger(hours) ? 0 : 1)} hours`;
  }, [retentionMinutes]);

  useEffect(() => {
    let cancelled = false;

    async function checkServer() {
      try {
        const response = await fetch(`${API_BASE}/healthz`);
        if (!cancelled) {
          setServerStatus(response.ok ? "online" : "offline");
        }
      } catch {
        if (!cancelled) {
          setServerStatus("offline");
        }
      }
    }

    void checkServer();
    const intervalId = window.setInterval(() => {
      void checkServer();
    }, 15000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadConfig() {
      const config = await fetchUploadConfig();
      if (cancelled) {
        return;
      }
      setUploadConfig(config);
      setRetentionMinutes((previous) => {
        if (previous < config.minRetentionMinutes) {
          return config.minRetentionMinutes;
        }
        if (previous > config.maxRetentionMinutes) {
          return config.maxRetentionMinutes;
        }
        return previous;
      });
    }

    void loadConfig();
    return () => {
      cancelled = true;
    };
  }, []);

  function onSelectFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      setSelectedFile(null);
      setFileError("");
      return;
    }

    const fileSizeMB = file.size / (1024 * 1024);
    if (fileSizeMB > maxFileSize) {
      setSelectedFile(null);
      setFileError(`File size exceeds ${maxFileSize}MB. Your file is ${fileSizeMB.toFixed(2)}MB.`);
      return;
    }

    const fileExtension = file.name.split(".").pop()?.toLowerCase() || "";
    if (DANGEROUS_EXTENSIONS.has(fileExtension)) {
      setSelectedFile(null);
      setFileError(`File type .${fileExtension} is not allowed for security reasons.`);
      return;
    }

    setSelectedFile(file);
    setFileError("");
    setSubmitted(false);
    setErrorMessage("");
    setCopyStatusMessage("");
  }

  function onRetentionInput(event: Event) {
    setRetentionMinutes(Number((event.target as HTMLInputElement).value));
  }

  function setEncryptionMode(mode: EncryptionMode) {
    if (mode === "client" && !clientEncryptionAvailable) {
      setEncryptionModeState("server");
      return;
    }
    setEncryptionModeState(mode);
  }

  function onPasswordInput(event: Event) {
    setPassword((event.target as HTMLInputElement).value);
  }

  function resetUploadFlow() {
    setUploadState("idle");
    setUploadProgress(0);
    setSubmitted(false);
    setSelectedFile(null);
    setPassword("");
    setDeleteWhenDownloaded(DEFAULT_DELETE_WHEN_DOWNLOADED);
    setErrorMessage("");
    setFileError("");
    setUploadedUrl("");
    setCopyStatusMessage("");
    setFileInputResetKey((prev) => prev + 1);
  }

  async function copyUploadUrl() {
    if (!uploadedUrl) {
      return;
    }

    try {
      await navigator.clipboard.writeText(uploadedUrl);
      setCopyStatusMessage("URL copied to clipboard.");
    } catch {
      setCopyStatusMessage("Could not copy automatically. Select and copy the URL manually.");
    }
  }

  function validateBeforeUpload(): string | null {
    if (!selectedFile) {
      return "A file is required to upload.";
    }

    if (!hasMinPassword) {
      return `Password must contain at least ${MIN_PASSWORD_LENGTH} characters.`;
    }

    if (!isValidRetention) {
      return "Upload form is invalid. Check retention and selected file.";
    }

    return null;
  }

  async function onSubmit(event: Event) {
    event.preventDefault();
    if (isInteractionLocked) {
      if (isServerDown) {
        setErrorMessage("Service is currently unavailable. Please try again when the server is up.");
      }
      return;
    }

    setSubmitted(true);

    const validationError = validateBeforeUpload();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    if (encryptionMode === "client" && !clientEncryptionAvailable) {
      setEncryptionModeState("server");
      setErrorMessage("Client-side encryption is not available on this device. Server-side encryption was selected instead. Please try again.");
      return;
    }

    const fileToUpload = selectedFile;
    if (!fileToUpload) {
      setErrorMessage("A file is required to upload.");
      return;
    }

    try {
      setUploadState("uploading");
      setUploadProgress(0);
      setErrorMessage("");

      const response = await uploadLocalPoc({
        file: fileToUpload,
        password,
        retentionMinutes,
        deleteWhenDownloaded,
        encryptionMode,
        onProgress: (progressPercent) => setUploadProgress(progressPercent)
      });

      setUploadProgress(100);
      setUploadState("success");
      setUploadedUrl(response.short_url);
      setCopyStatusMessage("");
      setErrorMessage("");
    } catch (error) {
      setUploadState("error");
      setUploadProgress(0);
      setErrorMessage((error as Error).message);
    }
  }

  return {
    retentionMinutes,
    selectedFile,
    password,
    deleteWhenDownloaded,
    encryptionMode,
    clientEncryptionAvailable,
    submitted,
    errorMessage,
    fileError,
    uploadedUrl,
    copyStatusMessage,
    uploadState,
    uploadProgress,
    serverStatus,
    maxFileSize,
    minRetentionMinutes,
    maxRetentionMinutes,
    fileInputResetKey,
    isValidRetention,
    hasMinPassword,
    selectedName,
    isServerDown,
    isInteractionLocked,
    canSubmit,
    humanRetention,
    setDeleteWhenDownloaded,
    setEncryptionMode,
    onSelectFile,
    onRetentionInput,
    onPasswordInput,
    copyUploadUrl,
    resetUploadFlow,
    onSubmit
  };
}
