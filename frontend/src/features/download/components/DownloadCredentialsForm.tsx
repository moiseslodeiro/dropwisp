import { DownloadFeedback } from "./DownloadFeedback";

type DownloadCredentialsFormProps = {
  password: string;
  submitted: boolean;
  hasPassword: boolean;
  credentialInputStateClass: string;
  isDownloading: boolean;
  isPasswordLocked: boolean;
  errorMessage: string;
  successMessage: string;
  downloadProgressMessage: string;
  onPasswordInput: (event: Event) => void;
  onSubmit: (event: Event) => void;
};

export function DownloadCredentialsForm(props: DownloadCredentialsFormProps) {
  return (
    <form className="space-y-4" onSubmit={props.onSubmit} autoComplete="off" data-lpignore="true" data-1p-ignore="true">
      <div className="hidden" aria-hidden="true">
        <input type="text" name="username" autoComplete="username" tabIndex={-1} />
        <input type="password" name="password" autoComplete="new-password" tabIndex={-1} />
      </div>
      <div className="form-control">
        <span className="label-text mb-2 text-sm font-semibold tracking-wide text-base-content/75">Password (required)</span>
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 z-10 pointer-events-none" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"></path>
            <circle cx="16.5" cy="7.5" r=".5" fill="currentColor"></circle>
          </svg>
          <input
            className={`input input-bordered w-full bg-base-100 text-base-content pl-10 pr-10 h-12 transition-colors focus:outline-none ${props.credentialInputStateClass}`}
            type="password"
            aria-label="Password"
            value={props.password}
            autoComplete="new-password"
            name="download_secret"
            autoCapitalize="off"
            autoCorrect="off"
            spellcheck={false}
            data-lpignore="true"
            data-1p-ignore="true"
            onInput={props.onPasswordInput}
            disabled={props.isDownloading || props.isPasswordLocked}
            required
          />
        </div>
        <p className="label-text text-xs mt-2 text-base-content/70">Use the password provided by the uploader.</p>
        {!props.hasPassword && props.submitted ? (
          <span className="mt-1 text-xs text-error">Password is required.</span>
        ) : null}
      </div>

      <button className="btn btn-primary btn-lg gap-2 w-full transition-all hover:shadow-lg" type="submit" disabled={!props.hasPassword || props.isDownloading || props.isPasswordLocked}>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
          <path d="M12 5v14" />
          <path d="M5 12l7 7 7-7" />
        </svg>
        {props.isDownloading ? "Downloading..." : "Decrypt and download"}
      </button>

      <DownloadFeedback
        isDownloading={props.isDownloading}
        downloadProgressMessage={props.downloadProgressMessage}
        errorMessage={props.errorMessage}
        successMessage={props.successMessage}
      />
    </form>
  );
}
