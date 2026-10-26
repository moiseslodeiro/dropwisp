type ServerStatus = "checking" | "online" | "offline";

type ServerStatusCardProps = {
  serverStatus: ServerStatus;
};

function getServerStatusLabel(status: ServerStatus): string {
  if (status === "online") {
    return "Service UP";
  }

  if (status === "offline") {
    return "Service Down (≧σ≦)";
  }

  return "Checking server";
}

function getServerStatusClass(status: ServerStatus): string {
  if (status === "online") {
    return "status status-success";
  }

  if (status === "offline") {
    return "status status-error";
  }

  return "status status-warning";
}

export function ServerStatusCard(props: ServerStatusCardProps) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-base-300 bg-base-100 px-4 py-3 text-xs">
      <span className={getServerStatusClass(props.serverStatus) + " shrink-0"} aria-hidden="true"></span>
      <div>
        <p className="font-semibold text-base-content/80">{getServerStatusLabel(props.serverStatus)}</p>
        <p className="text-base-content/50">API backend</p>
      </div>
    </div>
  );
}
