import { ProgressBanner } from "../../shared/components/ProgressBanner";
import { StatusBanner } from "../../shared/components/StatusBanner";
import { type UploadState } from "../hooks/useUploadFlow";

type UploadFeedbackProps = {
  uploadState: UploadState;
  uploadProgress: number;
  errorMessage: string;
  uploadedUrl: string;
  copyStatusMessage: string;
  submitted: boolean;
  selectedName: string;
  humanRetention: string;
  onCopyUrl: () => void;
  onReset: () => void;
};

export function UploadFeedback(props: UploadFeedbackProps) {
  return (
    <>
      {props.uploadState === "uploading" ? (
        <ProgressBanner message="Upload progress" value={props.uploadProgress} />
      ) : null}

      {props.errorMessage ? (
        <StatusBanner tone="error" role="alert" live="assertive">
          {props.errorMessage}
        </StatusBanner>
      ) : null}

      {props.uploadState === "idle" && props.submitted && props.selectedName ? (
        <div className="rounded-box border border-success/30 bg-success/10 p-3 text-sm">
          Ready to upload: <strong>{props.selectedName}</strong> for <strong>{props.humanRetention}</strong>.
        </div>
      ) : null}

      {props.uploadedUrl ? (
        <StatusBanner tone="success" className="space-y-2">
          <p className="font-medium">Share URL</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input className="input input-bordered w-full bg-base-100 outline-none" type="text" value={props.uploadedUrl} readOnly aria-label="Upload URL" autoComplete="off" />
            <button className="btn btn-outline" type="button" onClick={props.onCopyUrl}>Copy URL</button>
          </div>
          {props.copyStatusMessage ? (
            <p className="text-xs text-success-content/90" role="status" aria-live="polite">{props.copyStatusMessage}</p>
          ) : null}
        </StatusBanner>
      ) : null}

      {props.uploadState !== "idle" && props.uploadState !== "uploading" ? (
        <button className="btn btn-outline w-full sm:w-auto" type="button" onClick={props.onReset}>
          Start new upload
        </button>
      ) : null}
    </>
  );
}
