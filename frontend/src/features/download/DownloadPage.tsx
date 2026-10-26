import { DownloadCredentialsForm } from "./components/DownloadCredentialsForm";
import { FeaturePageLayout } from "../shared/components/FeaturePageLayout";
import { InfoDisclaimer } from "../shared/components/InfoDisclaimer";
import { useDownloadFlow } from "./hooks/useDownloadFlow";

type DownloadPageProps = {
  downloadId: string;
};

export function DownloadPage({ downloadId }: DownloadPageProps) {
  const {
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
  } = useDownloadFlow({ downloadId });

  return (
    <FeaturePageLayout
      maxWidthClassName="max-w-xl"
      title="Download Protected File"
      subtitle={`ID: ${downloadId}`}
      main={
        <main className="rounded-box border border-base-300 bg-base-100 p-4 text-sm space-y-4">
          <DownloadCredentialsForm
            password={password}
            submitted={submitted}
            hasPassword={hasPassword}
            credentialInputStateClass={credentialInputStateClass}
            isDownloading={isDownloading}
            isPasswordLocked={isPasswordLocked}
            errorMessage={errorMessage}
            successMessage={successMessage}
            downloadProgressMessage={downloadProgressMessage}
            onPasswordInput={onPasswordInput}
            onSubmit={onSubmit}
          />
        </main>
      }
      afterMain={<InfoDisclaimer />}
    />
  );
}
