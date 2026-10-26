type ProgressBannerProps = {
  message: string;
  detail?: string;
  value?: number;
  max?: number;
};

export function ProgressBanner(props: ProgressBannerProps) {
  return (
    <div className="space-y-2 rounded-box border border-info/30 bg-info/10 p-3 text-sm" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <span>{props.message}</span>
        {typeof props.value === "number" ? (
          <span>{Math.round(props.value)}%</span>
        ) : null}
      </div>
      {typeof props.value === "number" ? (
        <progress className="progress progress-info w-full" value={props.value} max={props.max ?? 100}></progress>
      ) : null}
      {props.detail ? <p className="text-xs text-base-content/80">{props.detail}</p> : null}
    </div>
  );
}
