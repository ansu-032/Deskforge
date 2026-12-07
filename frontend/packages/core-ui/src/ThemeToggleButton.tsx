import type { ThemeMode } from "./types";

interface ThemeToggleButtonProps {
  theme: ThemeMode;
  onToggle: (nextTheme: ThemeMode) => void;
}

export function resolveEffectiveTheme(theme: ThemeMode): "light" | "dark" {
  if (theme === "dark" || theme === "light") return theme;
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export function ThemeToggleButton({ theme, onToggle }: ThemeToggleButtonProps) {
  const effective = resolveEffectiveTheme(theme);
  const nextTheme: ThemeMode = effective === "dark" ? "light" : "dark";
  const label = effective === "dark" ? "Switch to light theme" : "Switch to dark theme";

  return (
    <button
      type="button"
      className="df-theme-toggle-btn"
      title={label}
      aria-label={label}
      onClick={() => onToggle(nextTheme)}
    >
      {effective === "dark" ? (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <circle cx="8" cy="8" r="3.2" />
          <path d="M8 1.5v1.4M8 13.1v1.4M1.5 8h1.4M13.1 8h1.4M3.4 3.4l1 1M11.6 11.6l1 1M12.6 3.4l-1 1M4.4 11.6l-1 1" />
        </svg>
      ) : (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M13.3 9.7A5.6 5.6 0 0 1 6.3 2.7a5.6 5.6 0 1 0 7 7z" />
        </svg>
      )}
    </button>
  );
}
