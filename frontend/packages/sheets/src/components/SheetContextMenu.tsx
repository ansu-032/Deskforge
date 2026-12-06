import { useEffect, useRef } from "react";

export interface SheetContextState {
  x: number;
  y: number;
  row: number;
  col: number;
}

interface SheetContextMenuProps {
  menu: SheetContextState | null;
  hasMergeSelected: boolean;
  canMerge: boolean;
  onClose: () => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onClear: () => void;
  onInsertRow: () => void;
  onDeleteRow: () => void;
  onInsertCol: () => void;
  onDeleteCol: () => void;
  onToggleMerge: () => void;
}

export function SheetContextMenu({
  menu,
  hasMergeSelected,
  canMerge,
  onClose,
  onCut,
  onCopy,
  onPaste,
  onClear,
  onInsertRow,
  onDeleteRow,
  onInsertCol,
  onDeleteCol,
  onToggleMerge,
}: SheetContextMenuProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menu) return;
    function onOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onClose, true);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onClose, true);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const menuWidth = 200;
  const approxHeight = 320;
  const left = Math.max(8, Math.min(menu.x, window.innerWidth - menuWidth - 8));
  const top = Math.max(8, Math.min(menu.y, window.innerHeight - approxHeight - 8));

  function run(fn: () => void) {
    fn();
    onClose();
  }

  return (
    <div
      ref={ref}
      className="df-context-menu"
      style={{ left, top, width: menuWidth }}
      role="menu"
      aria-label="Cell context menu"
    >
      <button type="button" role="menuitem" className="df-context-item" onClick={() => run(onCut)}>
        <span>Cut</span>
        <span className="df-context-shortcut">Ctrl+X</span>
      </button>
      <button type="button" role="menuitem" className="df-context-item" onClick={() => run(onCopy)}>
        <span>Copy</span>
        <span className="df-context-shortcut">Ctrl+C</span>
      </button>
      <button type="button" role="menuitem" className="df-context-item" onClick={() => run(onPaste)}>
        <span>Paste</span>
        <span className="df-context-shortcut">Ctrl+V</span>
      </button>
      <button type="button" role="menuitem" className="df-context-item" onClick={() => run(onClear)}>
        <span>Clear Contents</span>
        <span className="df-context-shortcut">Del</span>
      </button>

      <div className="df-context-divider" />

      <button type="button" role="menuitem" className="df-context-item" onClick={() => run(onInsertRow)}>
        <span>Insert Row Above</span>
      </button>
      <button type="button" role="menuitem" className="df-context-item" onClick={() => run(onInsertCol)}>
        <span>Insert Column Left</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="df-context-item"
        disabled={!canMerge && !hasMergeSelected}
        onClick={() => run(onToggleMerge)}
      >
        <span>{hasMergeSelected ? "Unmerge Cells" : "Merge Cells"}</span>
      </button>

      <div className="df-context-divider" />

      <button
        type="button"
        role="menuitem"
        className="df-context-item df-context-item-danger"
        onClick={() => run(onDeleteRow)}
      >
        <span>Delete Row</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="df-context-item df-context-item-danger"
        onClick={() => run(onDeleteCol)}
      >
        <span>Delete Column</span>
      </button>
    </div>
  );
}
