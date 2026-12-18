import { useState } from "preact/hooks";
import { type EncryptionMode } from "../../../api/client";
import { UploadAdvancedOptions } from "./UploadAdvancedOptions";

const MIN_PASSWORD_LENGTH = 8;
const PASSWORD_SPECIAL_CHARS = String.raw`!@#$%^&*()_+-=[]{};':"\|,.<>/?`;

type PasswordStrength = "weak" | "medium" | "strong";

export type UploadFieldsProps = {
  isInteractionLocked: boolean;
  clientEncryptionAvailable: boolean;
  isValidRetention: boolean;
  retentionMinutes: number;
  minRetentionMinutes: number;
  maxRetentionMinutes: number;
  humanRetention: string;
  hasMinPassword: boolean;
  password: string;
  submitted: boolean;
  deleteWhenDownloaded: boolean;
  encryptionMode: EncryptionMode;
  maxFileSize: number;
  fileError: string;
  fileInputResetKey: number;
  onSelectFile: (event: Event) => void;
  onRetentionInput: (event: Event) => void;
  onPasswordInput: (event: Event) => void;
  onDeleteChange: (value: boolean) => void;
  onEncryptionModeChange: (mode: EncryptionMode) => void;
};

function getPasswordStrength(password: string): PasswordStrength {
  if (password.length === 0) {
    return "weak";
  }

  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumbers = /\d/.test(password);
  const hasSpecialChars = Array.from(password).some((character) => PASSWORD_SPECIAL_CHARS.includes(character));

  const strengthScore = [hasLowerCase, hasUpperCase, hasNumbers, hasSpecialChars].filter(Boolean).length;

  if (password.length < 8 || strengthScore < 2) {
    return "weak";
  }
  if (password.length < 12 || strengthScore < 3) {
    return "medium";
  }
  return "strong";
}

function getPasswordInputClass(passwordValue: string, strength: PasswordStrength): string {
  if (!passwordValue) {
    return "";
  }

  if (strength === "weak") {
    return "input-error";
  }

  if (strength === "medium") {
    return "input-warning";
  }

  return "input-success";
}

function getPasswordStrengthTone(strength: PasswordStrength): { label: string; className: string } {
  if (strength === "weak") {
    return { label: "Weak", className: "text-error" };
  }

  if (strength === "medium") {
    return { label: "Medium", className: "text-warning" };
  }

  return { label: "Strong", className: "text-success" };
}

export function UploadFields(props: UploadFieldsProps) {
  const [showPassword, setShowPassword] = useState(false);
  const passwordStrength = getPasswordStrength(props.password);
  const isControlsDisabled = props.isInteractionLocked;
  const passwordInputClass = getPasswordInputClass(props.password, passwordStrength);
  const passwordStrengthTone = getPasswordStrengthTone(passwordStrength);

  return (
    <fieldset
      className={`fieldset gap-5 rounded-lg p-1 md:gap-6 md:p-6 ${
        isControlsDisabled ? "bg-base-200/60 opacity-70" : ""
      }`}
      aria-disabled={isControlsDisabled}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="form-control">
          <div className="flex items-start justify-between mb-3 gap-2">
            <span className="label-text text-sm font-semibold tracking-wide text-base-content/75">Choose file</span>
            <div className="tooltip tooltip-left tooltip-info flex-shrink-0" data-tip="Allowed: images, documents, audio, video, archives (zip, rar, 7z, tar, gz), source code, PDFs. Blocked: executables, scripts (.exe, .bat, .sh, .ps1, .jar...)">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-base-content/40 cursor-help hover:text-info transition-colors">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="16" x2="12" y2="12"></line>
                <line x1="12" y1="8" x2="12.01" y2="8"></line>
              </svg>
            </div>
          </div>
          <input
            key={props.fileInputResetKey}
            className={`file-input file-input-primary w-full bg-base-100 h-12 ${props.fileError ? "file-input-error" : ""}`}
            type="file"
            aria-label="Choose file"
            onChange={props.onSelectFile}
            disabled={props.isInteractionLocked}
            autoComplete="off"
            name="upload_file"
            required
          />
          <p className="label-text text-xs mt-2 text-base-content/70">Max size {props.maxFileSize}MB</p>
          {props.fileError ? (
            <span className="mt-1 text-xs text-error">{props.fileError}</span>
          ) : null}
        </label>

        <div className="form-control">
          <div className="mb-3">
            <span className="label-text text-sm font-semibold tracking-wide text-base-content/75">Password (required)</span>
          </div>
          <div className="relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 z-10 pointer-events-none" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"></path>
              <circle cx="16.5" cy="7.5" r=".5" fill="currentColor"></circle>
            </svg>
            <input
              className={`input input-bordered w-full bg-base-100 text-base-content pl-10 pr-10 h-12 transition-colors focus:outline-none ${passwordInputClass}`}
              type={showPassword ? "text" : "password"}
              aria-label="Password"
              value={props.password}
              onInput={props.onPasswordInput}
              disabled={props.isInteractionLocked}
              autoComplete="new-password"
              name="upload_secret"
              autoCapitalize="off"
              autoCorrect="off"
              spellcheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              aria-describedby={!props.hasMinPassword && props.submitted ? "password-help" : undefined}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-base-content/70 hover:text-base-content/90 z-10 p-0 bg-transparent border-0 cursor-pointer transition-colors"
              disabled={props.isInteractionLocked}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                  <circle cx="12" cy="12" r="3"></circle>
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                  <line x1="1" y1="1" x2="23" y2="23"></line>
                </svg>
              )}
            </button>
          </div>
          <p className="label-text text-xs mt-2 text-base-content/70">Minimum {MIN_PASSWORD_LENGTH} characters</p>
          {props.password ? (
            <div className="mt-2 text-xs font-medium">
              Strength: <span className={passwordStrengthTone.className}>
                {passwordStrengthTone.label}
              </span>
            </div>
          ) : null}
          {!props.hasMinPassword && props.submitted ? (
            <span id="password-help" className="mt-1 text-xs text-error">Password must contain at least {MIN_PASSWORD_LENGTH} characters.</span>
          ) : null}
        </div>
      </div>

      <UploadAdvancedOptions
        isControlsDisabled={isControlsDisabled}
        clientEncryptionAvailable={props.clientEncryptionAvailable}
        isValidRetention={props.isValidRetention}
        retentionMinutes={props.retentionMinutes}
        minRetentionMinutes={props.minRetentionMinutes}
        maxRetentionMinutes={props.maxRetentionMinutes}
        humanRetention={props.humanRetention}
        encryptionMode={props.encryptionMode}
        deleteWhenDownloaded={props.deleteWhenDownloaded}
        onRetentionInput={props.onRetentionInput}
        onEncryptionModeChange={props.onEncryptionModeChange}
        onDeleteChange={props.onDeleteChange}
      />
    </fieldset>
  );
}
