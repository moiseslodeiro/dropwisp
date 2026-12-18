import { type ComponentChildren } from "preact";
import logo from "../../../assets/logo.svg";

type FeaturePageLayoutProps = {
  maxWidthClassName: string;
  title: string;
  subtitle: string;
  main: ComponentChildren;
  afterMain?: ComponentChildren;
  footer?: ComponentChildren;
};

const APP_VERSION = (globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ ?? "dev";

export function FeaturePageLayout(props: FeaturePageLayoutProps) {
  const isLegacyUi =
    typeof document !== "undefined" &&
    (" " + document.documentElement.className + " ").indexOf(" legacy-ui ") !== -1;

  return (
    <div className="min-h-screen bg-base-200 bg-pattern px-4 py-8 sm:px-6 lg:px-8">
      <div className={`mx-auto w-full ${props.maxWidthClassName}`}>
        <header className="mb-6 border-b border-base-300 pb-3">
          <div className="flex items-center gap-2.5">
            {isLegacyUi ? (
              <span className="legacy-logo" aria-hidden="true">D</span>
            ) : (
              <img src={logo} className="h-7 w-7 sm:h-10 sm:w-10" alt="Dropwisp logo" width="40" height="40" decoding="async" fetchPriority="high" />
            )}
            <div>
              <h1 className="text-base sm:text-xl font-bold tracking-tight" style={{ fontFamily: "Outfit, Noto Sans JP, Noto Sans, Vazirmatn, sans-serif" }}>{props.title}</h1>
              <p className="text-xs sm:text-sm text-base-content/70">{props.subtitle}</p>
            </div>
          </div>
        </header>

        {props.main}

        {props.afterMain ? (
          <section className="mt-8">
            {props.afterMain}
          </section>
        ) : null}

        {props.footer ? (
          <footer className="mt-10 border-t border-base-300 pt-4">
            {props.footer}
            <p className="mt-3 text-center text-xs text-base-content/50">Version: {APP_VERSION}</p>
          </footer>
        ) : (
          <p className="mt-3 text-center text-xs text-base-content/50">Version: {APP_VERSION}</p>
        )}
      </div>
    </div>
  );
}
