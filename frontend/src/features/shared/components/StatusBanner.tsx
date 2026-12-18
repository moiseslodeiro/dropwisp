import { type ComponentChildren } from "preact";

type StatusTone = "info" | "success" | "warning" | "error";

type StatusBannerProps = {
  tone: StatusTone;
  role?: "status" | "alert";
  live?: "polite" | "assertive";
  className?: string;
  children: ComponentChildren;
};

const TONE_CLASS_MAP: Record<StatusTone, string> = {
  info: "border-info/30 bg-info/10",
  success: "border-success/30 bg-success/10",
  warning: "border-warning/30 bg-warning/10",
  error: "border-error/30 bg-error/10"
};

export function StatusBanner(props: StatusBannerProps) {
  const role = props.role ?? "status";
  const live = props.live ?? "polite";
  const className = props.className ?? "";

  return (
    <div
      className={`rounded-box border p-3 text-sm ${TONE_CLASS_MAP[props.tone]} ${className}`.trim()}
      role={role}
      aria-live={live}
    >
      {props.children}
    </div>
  );
}
