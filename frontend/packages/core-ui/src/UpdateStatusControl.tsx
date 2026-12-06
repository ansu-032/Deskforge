import { useState } from "react";
import type { UpdateCheckResult } from "./types";

interface UpdateStatusControlProps {
  update: UpdateCheckResult | null;
  checking: boolean;
  onCheckNow: () => void;
  onOpenUrl: (url: string) => void;
}

export function UpdateStatusControl({
  update,
  checking,
  onCheckNow,
  onOpenUrl,
}: UpdateStatusControlProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const hasUpdate = Boolean(update?.update_available && !dismissed);

  return (
    <div className="df-update-control">
      {hasUpdate ? (
        <button
          type="button"
          className="df-update-pill"
          title={`New update v${update?.latest_version ?? ""} available`}
          onClick={() => setDetailsOpen((p) => !p)}
        >
          Update v{update?.latest_version} available
        </button>
      ) : (
        <button
          type="button"
          className="df-update-link-btn"
          disabled={checking}
          title={
            update?.status === "offline"
              ? "Offline or release feed unavailable — click to retry"
              : update?.status === "up_to_date"
                ? `Up to date (v${update.current_version})`
                : "Check for Deskforge updates"
          }
          onClick={onCheckNow}
        >
          {checking
            ? "Checking..."
            : update?.status === "up_to_date"
              ? `v${update.current_version} (Latest)`
              : update?.status === "offline"
                ? "Offline · Retry updates"
                : "Check updates"}
        </button>
      )}

      {detailsOpen && update?.update_available && (
        <div className="df-update-popover" role="dialog" aria-label="Update details">
          <div className="df-update-pop-title">
            {update.release_name || `Deskforge v${update.latest_version}`}
          </div>
          <div className="df-update-pop-meta">
            Installed: v{update.current_version} → Latest: v{update.latest_version}
          </div>
          {update.release_notes && <p className="df-update-pop-notes">{update.release_notes}</p>}
          <div className="df-update-pop-actions">
            {update.release_url && (
              <button
                type="button"
                className="df-core-btn df-core-btn-primary"
                onClick={() => {
                  onOpenUrl(update.release_url!);
                  setDetailsOpen(false);
                }}
              >
                View Release
              </button>
            )}
            <button
              type="button"
              className="df-core-btn"
              onClick={() => {
                setDismissed(true);
                setDetailsOpen(false);
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
