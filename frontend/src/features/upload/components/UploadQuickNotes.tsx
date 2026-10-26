import { type EncryptionMode } from "../../../api/client";

type UploadQuickNotesProps = {
  encryptionMode: EncryptionMode;
  deleteWhenDownloaded: boolean;
};

export function UploadQuickNotes(props: UploadQuickNotesProps) {
  return (
    <div className="rounded-box border border-base-300 bg-base-100 p-4 text-sm space-y-3">
      <h2 className="font-semibold text-base flex items-center gap-2">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
          <circle cx="12" cy="12" r="10"></circle>
          <path d="M12 16v-4"></path>
          <path d="M12 8h.01"></path>
        </svg>
        Quick Notes
      </h2>
      <div className="space-y-2 text-base-content/80 text-xs">
        {props.encryptionMode === "client" ? (
          <>
            <p className="flex items-start gap-2">
              <svg className="w-3.5 h-3.5 mt-0.5 shrink-0 text-primary" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
              <span><strong>End-to-end encrypted</strong> - only you and recipient can decrypt</span>
            </p>
            <p className="flex items-start gap-2">
              <svg className="w-3.5 h-3.5 mt-0.5 shrink-0 text-primary" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
              <span><strong>Zero-knowledge</strong> - server never has access to original files</span>
            </p>
          </>
        ) : (
          <>
            <p className="flex items-start gap-2">
              <svg className="w-3.5 h-3.5 mt-0.5 shrink-0 text-primary" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path></svg>
              <span><strong>Faster processing</strong> - server handles encryption</span>
            </p>
            <p className="flex items-start gap-2">
              <svg className="w-3.5 h-3.5 mt-0.5 shrink-0 text-warning" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
              <span><strong>Server-side encryption</strong> - server can access files during processing</span>
            </p>
          </>
        )}
        <div className="pt-2 border-t border-base-300 space-y-1.5">
          <p className="flex items-start gap-2">
            <svg className="w-3.5 h-3.5 mt-0.5 shrink-0 text-info" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path></svg>
            <span>Files are automatically deleted after the retention period expires</span>
          </p>
          {props.deleteWhenDownloaded ? (
            <p className="flex items-start gap-2">
              <svg className="w-3.5 h-3.5 mt-0.5 shrink-0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>
              <span><strong>Single-use link</strong> - file is deleted immediately after the first download</span>
            </p>
          ) : (
            <p className="flex items-start gap-2">
              <svg className="w-3.5 h-3.5 mt-0.5 shrink-0 text-base-content/40" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14"></path><path d="M5 12l7 7 7-7"></path></svg>
              <span className="text-base-content/60">Link can be downloaded multiple times until it expires</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
