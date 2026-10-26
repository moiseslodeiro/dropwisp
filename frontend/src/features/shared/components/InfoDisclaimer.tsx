type InfoDisclaimerProps = {
  containerClassName?: string;
  detailsClassName?: string;
};

export function InfoDisclaimer(props: InfoDisclaimerProps) {
  const containerClassName = props.containerClassName ?? "rounded-box border border-base-300 bg-base-100/90 overflow-hidden";
  const detailsClassName = props.detailsClassName ?? "collapse collapse-arrow border-0";

  return (
    <div className={containerClassName}>
      <details className={detailsClassName}>
        <summary className="collapse-title text-sm font-semibold">Information and Disclaimer</summary>
        <div className="collapse-content text-sm text-base-content/80 space-y-3">
          <div>
            <h4 className="font-semibold text-base-content mb-1">About TempShare</h4>
            <p>TempShare is a temporary file-sharing service designed for quick, secure exchanges of documents and files. This is a proof-of-concept implementation and should not be relied upon for permanent storage or archival purposes.</p>
          </div>
          <div>
            <h4 className="font-semibold text-base-content mb-1">Security &amp; Privacy</h4>
            <p>TempShare offers dual encryption modes: client-side end-to-end encryption (recommended, zero-knowledge) and server-side encryption. Even with encryption enabled, we recommend not uploading sensitive personal data, regulated content, or business-critical materials without implementing additional security controls and maintaining backups.</p>
          </div>
          <div>
            <h4 className="font-semibold text-base-content mb-1">Disclaimer</h4>
            <p>TempShare is provided "as-is" without any warranties. We are not responsible for data loss, unauthorized access, or unavailability of the service. Users assume full responsibility for the content they upload. Files will be automatically deleted after their retention period expires. For sensitive information, please encrypt locally before uploading.</p>
          </div>
          <div>
            <h4 className="font-semibold text-base-content mb-1">Repository &amp; Contributions</h4>
            <p>TempShare is an open-source project. Visit our GitHub repository at <a href="https://github.com/securefiles/tempshare" target="_blank" rel="noopener noreferrer" className="link link-primary">github.com/securefiles/tempshare</a> for source code, documentation, issue tracking, and to contribute. For security concerns, please report privately to security@tempshare.dev.</p>
          </div>
        </div>
      </details>
    </div>
  );
}
