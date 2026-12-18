import { type EncryptionMode } from "../../../api/client";

function formatRetentionLimit(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  }
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

type UploadAdvancedOptionsProps = {
  isControlsDisabled: boolean;
  clientEncryptionAvailable: boolean;
  isValidRetention: boolean;
  retentionMinutes: number;
  minRetentionMinutes: number;
  maxRetentionMinutes: number;
  humanRetention: string;
  encryptionMode: EncryptionMode;
  deleteWhenDownloaded: boolean;
  onRetentionInput: (event: Event) => void;
  onEncryptionModeChange: (mode: EncryptionMode) => void;
  onDeleteChange: (value: boolean) => void;
};

export function UploadAdvancedOptions(props: UploadAdvancedOptionsProps) {
  return (
    <details className={`group rounded-lg border border-base-300 bg-base-100 ${props.isControlsDisabled ? "pointer-events-none" : ""}`}>
      <summary
        className={`flex items-center justify-between list-none rounded-lg px-4 py-3 transition-colors ${
          props.isControlsDisabled ? "cursor-not-allowed bg-base-300/60" : "cursor-pointer bg-base-200/60 hover:bg-base-200"
        }`}
        onClick={(event) => {
          if (props.isControlsDisabled) {
            event.preventDefault();
          }
        }}
        aria-disabled={props.isControlsDisabled}
      >
        <div className="flex items-center gap-2">
          <svg className="w-4 h-4 text-base-content/50" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"></path>
            <circle cx="12" cy="12" r="3"></circle>
          </svg>
          <span className="label-text text-sm font-semibold tracking-wide text-base-content/75">Options</span>
        </div>
        <svg className="w-4 h-4 text-base-content/40 transition-transform group-open:rotate-180" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </summary>
      <div className="px-4 pb-4 pt-3 space-y-4">
        <div className="form-control">
          <span className="label-text mb-3 text-sm font-semibold tracking-wide text-base-content/75">
            Retention ({formatRetentionLimit(props.minRetentionMinutes)} to {formatRetentionLimit(props.maxRetentionMinutes)})
          </span>
          <div className="relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 z-10 pointer-events-none text-base-content/40" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
            <input
              className={`input input-bordered w-full bg-base-100 text-base-content pl-10 shadow-sm ${props.isValidRetention ? "" : "input-error"}`}
              type="number"
              aria-label="Retention minutes"
              min={props.minRetentionMinutes}
              max={props.maxRetentionMinutes}
              step={1}
              value={props.retentionMinutes}
              onInput={props.onRetentionInput}
              disabled={props.isControlsDisabled}
              autoComplete="off"
              required
            />
          </div>
          <span className="mt-2 text-xs text-base-content/70">Selected: {props.humanRetention}</span>
          {!props.isValidRetention ? (
            <span className="mt-1 text-xs text-error">
              Retention must be between {formatRetentionLimit(props.minRetentionMinutes)} and{" "}
              {formatRetentionLimit(props.maxRetentionMinutes)}.
            </span>
          ) : null}
        </div>

        <div className="form-control">
          <span className="label-text mb-3 text-sm font-semibold tracking-wide text-base-content/75">Encryption mode</span>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => props.onEncryptionModeChange("client")}
              disabled={props.isControlsDisabled || !props.clientEncryptionAvailable}
              className={`flex flex-col items-start gap-2 rounded-lg border-1 p-4 transition-all ${
                props.clientEncryptionAvailable ? "cursor-pointer hover:border-primary/50" : "cursor-not-allowed opacity-60"
              } ${
                props.encryptionMode === "client"
                  ? "border-primary bg-primary/10"
                  : "border-base-300 bg-base-100"
              }`}
            >
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                  <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                </svg>
                <span className="font-semibold text-base-content">Client-side</span>
                {props.clientEncryptionAvailable ? (
                  <span className="badge badge-sm badge-primary">Recommended</span>
                ) : (
                  <span className="badge badge-sm badge-warning">Unavailable</span>
                )}
              </div>
              <p className="text-xs text-base-content/70">
                {props.clientEncryptionAvailable
                  ? "Encrypted in your browser. Server can't access files."
                  : "Not supported on this device."}
              </p>
            </button>

            <button
              type="button"
              onClick={() => props.onEncryptionModeChange("server")}
              disabled={props.isControlsDisabled}
              className={`flex flex-col items-start gap-2 rounded-lg border-1 p-4 transition-all cursor-pointer ${
                props.encryptionMode === "server"
                  ? "border-primary bg-primary/10"
                  : "border-base-300 bg-base-100 hover:border-primary/50"
              }`}
            >
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect>
                  <rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect>
                  <line x1="6" y1="6" x2="6" y2="6.01"></line>
                  <line x1="6" y1="18" x2="6" y2="18.01"></line>
                </svg>
                <span className="font-semibold text-base-content">Server-side</span>
                {!props.clientEncryptionAvailable ? (
                  <span className="badge badge-sm badge-primary">Default</span>
                ) : null}
              </div>
              <p className="text-xs text-base-content/70">Encrypted on server. Faster processing.</p>
            </button>
          </div>
        </div>

        <div className="form-control">
          <span className="label-text mb-3 text-sm font-semibold tracking-wide text-base-content/75">After download</span>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => props.onDeleteChange(true)}
              disabled={props.isControlsDisabled}
              className={`flex flex-col items-start gap-2 rounded-lg border-1 p-4 transition-all cursor-pointer ${
                props.deleteWhenDownloaded
                  ? "border-primary bg-primary/10"
                  : "border-base-300 bg-base-100 hover:border-primary/50"
              }`}
            >
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                  <path d="M10 11v6"></path>
                  <path d="M14 11v6"></path>
                  <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
                </svg>
                <span className="font-semibold text-base-content">Delete after download</span>
              </div>
              <p className="text-xs text-base-content/70">Single-use link - removed after first access.</p>
            </button>

            <button
              type="button"
              onClick={() => props.onDeleteChange(false)}
              disabled={props.isControlsDisabled}
              className={`flex flex-col items-start gap-2 rounded-lg border-1 p-4 transition-all cursor-pointer ${
                !props.deleteWhenDownloaded
                  ? "border-primary bg-primary/10"
                  : "border-base-300 bg-base-100 hover:border-primary/50"
              }`}
            >
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 5v14"></path>
                  <path d="M5 12l7 7 7-7"></path>
                </svg>
                <span className="font-semibold text-base-content">Keep file</span>
              </div>
              <p className="text-xs text-base-content/70">Reusable link until retention expires.</p>
            </button>
          </div>
        </div>
      </div>
    </details>
  );
}
