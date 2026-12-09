import { useEffect } from "react";
import type { AlignOperation } from "../types";

export interface SlideContextMenuState {
  x: number;
  y: number;
}

interface SlideContextMenuProps {
  menu: SlideContextMenuState | null;
  hasSelection: boolean;
  hasClipboard: boolean;
  onClose: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onReorder: (dir: "forward" | "backward") => void;
  onAlign: (op: AlignOperation) => void;
  onDelete: () => void;
}

export function SlideContextMenu({
  menu,
  hasSelection,
  hasClipboard,
  onClose,
  onCopy,
  onCut,
  onPaste,
  onDuplicate,
  onReorder,
  onAlign,
  onDelete,
}: SlideContextMenuProps) {
  useEffect(() => {
    if (!menu) return;
    const handleDismiss = () => onClose();
    window.addEventListener("click", handleDismiss);
    window.addEventListener("blur", handleDismiss);
    return () => {
      window.removeEventListener("click", handleDismiss);
      window.removeEventListener("blur", handleDismiss);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  return (
    <div
      className="df-context-menu"
      style={{ left: menu.x, top: menu.y }}
      role="menu"
      onClick={(e) => e.stopPropagation()}
    >
      <button type="button" className="df-context-item" disabled={!hasSelection} onClick={() => { onCopy(); onClose(); }}>
        <span>Copy</span>
        <span className="df-context-shortcut">Ctrl+C</span>
      </button>
      <button type="button" className="df-context-item" disabled={!hasSelection} onClick={() => { onCut(); onClose(); }}>
        <span>Cut</span>
        <span className="df-context-shortcut">Ctrl+X</span>
      </button>
      <button type="button" className="df-context-item" disabled={!hasClipboard} onClick={() => { onPaste(); onClose(); }}>
        <span>Paste</span>
        <span className="df-context-shortcut">Ctrl+V</span>
      </button>
      <button type="button" className="df-context-item" disabled={!hasSelection} onClick={() => { onDuplicate(); onClose(); }}>
        <span>Duplicate</span>
        <span className="df-context-shortcut">Ctrl+D</span>
      </button>

      <div className="df-context-divider" />

      <button type="button" className="df-context-item" disabled={!hasSelection} onClick={() => { onReorder("forward"); onClose(); }}>
        <span>Bring Forward</span>
      </button>
      <button type="button" className="df-context-item" disabled={!hasSelection} onClick={() => { onReorder("backward"); onClose(); }}>
        <span>Send Backward</span>
      </button>

      <div className="df-context-divider" />

      <button type="button" className="df-context-item" disabled={!hasSelection} onClick={() => { onAlign("left"); onClose(); }}>
        <span>Align Left</span>
      </button>
      <button type="button" className="df-context-item" disabled={!hasSelection} onClick={() => { onAlign("center"); onClose(); }}>
        <span>Align Center</span>
      </button>
      <button type="button" className="df-context-item" disabled={!hasSelection} onClick={() => { onAlign("right"); onClose(); }}>
        <span>Align Right</span>
      </button>
      <button type="button" className="df-context-item" disabled={!hasSelection} onClick={() => { onAlign("middle"); onClose(); }}>
        <span>Align Middle</span>
      </button>

      <div className="df-context-divider" />

      <button type="button" className="df-context-item df-context-item-danger" disabled={!hasSelection} onClick={() => { onDelete(); onClose(); }}>
        <span>Delete</span>
        <span className="df-context-shortcut">Del</span>
      </button>
    </div>
  );
}
