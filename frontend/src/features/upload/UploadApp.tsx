import { ServerStatusCard } from "./components/ServerStatusCard";
import { UploadFeedback } from "./components/UploadFeedback";
import { UploadFields } from "./components/UploadFields";
import { UploadQuickNotes } from "./components/UploadQuickNotes";
import { UploadSelectionSummary } from "./components/UploadSelectionSummary";
import { FeaturePageLayout } from "../shared/components/FeaturePageLayout";
import { InfoDisclaimer } from "../shared/components/InfoDisclaimer";
import { StatusBanner } from "../shared/components/StatusBanner";
import { useUploadFlow } from "./hooks/useUploadFlow";

export function UploadApp() {
  const {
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
    canSubmit,
    humanRetention,
    isInteractionLocked,
    setDeleteWhenDownloaded,
    setEncryptionMode,
    onSelectFile,
    onRetentionInput,
    onPasswordInput,
    copyUploadUrl,
    resetUploadFlow,
    onSubmit
  } = useUploadFlow();

  return (
    <FeaturePageLayout
      maxWidthClassName="max-w-5xl"
      title="Dropwisp"
      subtitle="Encrypted temporary uploads"
      main={
        <main className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <form
            className="rounded-box border border-base-300 bg-base-100 p-4 text-sm space-y-4"
            onSubmit={onSubmit}
            autoComplete="off"
            data-lpignore="true"
            data-1p-ignore="true"
          >
            <div className="hidden" aria-hidden="true">
              <input type="text" name="username" autoComplete="username" tabIndex={-1} />
              <input type="password" name="password" autoComplete="new-password" tabIndex={-1} />
            </div>
            {!clientEncryptionAvailable ? (
              <StatusBanner tone="warning" role="status">
                <p className="font-semibold">Client-side encryption is not available on this device.</p>
                <p className="text-xs text-base-content/75">Server-side encryption is selected by default.</p>
              </StatusBanner>
            ) : null}
            <UploadFields
              isInteractionLocked={isInteractionLocked}
              clientEncryptionAvailable={clientEncryptionAvailable}
              isValidRetention={isValidRetention}
              retentionMinutes={retentionMinutes}
              minRetentionMinutes={minRetentionMinutes}
              maxRetentionMinutes={maxRetentionMinutes}
              humanRetention={humanRetention}
              hasMinPassword={hasMinPassword}
              password={password}
              submitted={submitted}
              deleteWhenDownloaded={deleteWhenDownloaded}
              encryptionMode={encryptionMode}
              maxFileSize={maxFileSize}
              fileError={fileError}
              fileInputResetKey={fileInputResetKey}
              onSelectFile={onSelectFile}
              onRetentionInput={onRetentionInput}
              onPasswordInput={onPasswordInput}
              onDeleteChange={setDeleteWhenDownloaded}
              onEncryptionModeChange={setEncryptionMode}
            />

            {selectedFile && hasMinPassword && isValidRetention ? (
              <UploadSelectionSummary
                fileName={selectedFile.name}
                fileSizeBytes={selectedFile.size}
                humanRetention={humanRetention}
                deleteWhenDownloaded={deleteWhenDownloaded}
              />
            ) : null}

            {uploadState !== "uploading" ? (
              <button className="btn btn-primary btn-lg gap-2 w-full transition-all hover:shadow-lg" disabled={!canSubmit} type="submit" aria-disabled={!canSubmit}>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="h-5 w-5">
                  <path d="M12 19V5" />
                  <path d="M5 12l7-7 7 7" />
                </svg>
                <span className="font-semibold">Upload encrypted file</span>
              </button>
            ) : null}

            <UploadFeedback
              uploadState={uploadState}
              uploadProgress={uploadProgress}
              errorMessage={errorMessage}
              uploadedUrl={uploadedUrl}
              copyStatusMessage={copyStatusMessage}
              submitted={submitted}
              selectedName={selectedName}
              humanRetention={humanRetention}
              onCopyUrl={copyUploadUrl}
              onReset={resetUploadFlow}
            />
          </form>

          <aside className="space-y-4">
            <ServerStatusCard serverStatus={serverStatus} />
            <UploadQuickNotes encryptionMode={encryptionMode} deleteWhenDownloaded={deleteWhenDownloaded} />
          </aside>
        </main>
      }
      footer={
        <InfoDisclaimer
          containerClassName="rounded-box border border-base-300 bg-base-100/90"
          detailsClassName="collapse collapse-arrow"
        />
      }
    />
  );
}
