type UploadSelectionSummaryProps = {
  fileName: string;
  fileSizeBytes: number;
  humanRetention: string;
  deleteWhenDownloaded: boolean;
};

export function UploadSelectionSummary(props: UploadSelectionSummaryProps) {
  return (
    <div className="rounded-lg border border-base-300 bg-base-200/50 px-4 py-3 text-xs text-base-content/70 space-y-1">
      <p className="flex items-center gap-2">
        <svg className="w-3.5 h-3.5 shrink-0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
        <span><strong className="text-base-content">{props.fileName}</strong> &middot; {(props.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB</span>
      </p>
      <p className="flex items-center gap-2">
        <svg className="w-3.5 h-3.5 shrink-0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
        <span>Expires after <strong className="text-base-content">{props.humanRetention}</strong></span>
      </p>
      <p className="flex items-center gap-2">
        {props.deleteWhenDownloaded ? (
          <svg className="w-3.5 h-3.5 shrink-0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>
        ) : (
          <svg className="w-3.5 h-3.5 shrink-0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14"></path><path d="M5 12l7 7 7-7"></path></svg>
        )}
        <span>{props.deleteWhenDownloaded ? <strong className="text-base-content">Deleted after first download</strong> : "Stays available until expiry"}</span>
      </p>
    </div>
  );
}
