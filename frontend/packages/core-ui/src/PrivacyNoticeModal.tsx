import { useState } from "react";

interface PrivacyNoticeModalProps {
  open: boolean;
  defaultCheckUpdates: boolean;
  onConfirm: (checkUpdates: boolean) => void;
}

export function PrivacyNoticeModal({
  open,
  defaultCheckUpdates,
  onConfirm,
}: PrivacyNoticeModalProps) {
  const [checkUpdates, setCheckUpdates] = useState(defaultCheckUpdates);

  if (!open) return null;

  return (
    <div className="df-core-modal-backdrop" role="dialog" aria-modal="true" aria-label="Offline Privacy Notice">
      <div className="df-core-modal">
        <div className="df-core-modal-header">
          <h2 className="df-core-modal-title">Welcome to Deskforge — 100% Local &amp; Private</h2>
        </div>

        <div className="df-core-modal-body">
          <p className="df-core-lead">
            Deskforge is built as a fully offline desktop suite. Your work belongs only to you:
          </p>
          <ul className="df-core-list">
            <li>
              <strong>Your data stays on this system only:</strong> Documents, spreadsheets, crash-recovery
              drafts, and settings are stored strictly on your computer — never uploaded to any cloud.
            </li>
            <li>
              <strong>No account or tracking:</strong> No sign-in, telemetry, or external file syncing.
            </li>
            <li>
              <strong>Smart local save locations:</strong> New files default to <code>~/Deskforge</code>;
              reopened files default to saving back inside their original folder.
            </li>
          </ul>

          <label className="df-core-checkbox">
            <input
              type="checkbox"
              checked={checkUpdates}
              onChange={(e) => setCheckUpdates(e.target.checked)}
            />
            <span>Notify me when a new Deskforge release is available (only checks public GitHub version tags)</span>
          </label>
        </div>

        <div className="df-core-modal-footer">
          <button
            type="button"
            className="df-core-btn df-core-btn-primary"
            onClick={() => onConfirm(checkUpdates)}
          >
            Got it, Start Working Offline
          </button>
        </div>
      </div>
    </div>
  );
}
