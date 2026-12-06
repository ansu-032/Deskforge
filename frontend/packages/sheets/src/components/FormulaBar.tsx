import { useEffect, useState, type FormEvent } from "react";
import { parseCellRef } from "../engine/address";

interface FormulaBarProps {
  addressLabel: string;
  formulaText: string;
  editingFormula: boolean;
  onStartEdit: () => void;
  onChangeFormula: (value: string) => void;
  onCommitFormula: () => void;
  onCancelFormula: () => void;
  onNavigateRef: (row: number, col: number) => void;
  onAutoSum: () => void;
}

export function FormulaBar({
  addressLabel,
  formulaText,
  onStartEdit,
  onChangeFormula,
  onCommitFormula,
  onCancelFormula,
  onNavigateRef,
  onAutoSum,
}: FormulaBarProps) {
  const [nameBox, setNameBox] = useState(addressLabel);

  useEffect(() => {
    setNameBox(addressLabel);
  }, [addressLabel]);

  function handleNameSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseCellRef(nameBox);
    if (parsed) {
      onNavigateRef(parsed.row, parsed.col);
    } else {
      setNameBox(addressLabel);
    }
  }

  return (
    <div className="df-formula-bar">
      <form onSubmit={handleNameSubmit} className="df-name-box-form">
        <input
          type="text"
          className="df-name-box"
          aria-label="Cell address"
          value={nameBox}
          onChange={(e) => setNameBox(e.target.value)}
          onBlur={() => setNameBox(addressLabel)}
        />
      </form>

      <button
        type="button"
        className="df-autosum-btn"
        title="Insert SUM formula (=SUM(...))"
        onClick={onAutoSum}
      >
        Σ
      </button>

      <span className="df-fx-badge" aria-hidden="true">
        fx
      </span>

      <input
        type="text"
        className="df-formula-input"
        aria-label="Formula bar"
        placeholder="Enter value or formula (e.g. =SUM(A1:A5))"
        value={formulaText}
        onFocus={onStartEdit}
        onChange={(e) => onChangeFormula(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onCommitFormula();
          } else if (e.key === "Escape") {
            e.preventDefault();
            onCancelFormula();
          }
        }}
      />
    </div>
  );
}
