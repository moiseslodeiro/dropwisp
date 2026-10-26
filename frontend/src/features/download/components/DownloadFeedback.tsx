import { ProgressBanner } from "../../shared/components/ProgressBanner";
import { StatusBanner } from "../../shared/components/StatusBanner";

type DownloadFeedbackProps = {
  isDownloading: boolean;
  downloadProgressMessage: string;
  errorMessage: string;
  successMessage: string;
};

export function DownloadFeedback(props: DownloadFeedbackProps) {
  return (
    <>
      {props.isDownloading ? (
        <ProgressBanner message="Preparing secure download..." detail={props.downloadProgressMessage} />
      ) : null}

      {props.errorMessage ? (
        <StatusBanner tone="error" role="alert" live="assertive">
          {props.errorMessage}
        </StatusBanner>
      ) : null}

      {props.successMessage ? (
        <StatusBanner tone="success">{props.successMessage}</StatusBanner>
      ) : null}
    </>
  );
}
