import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function BaseIcon({ children, ...props }: IconProps) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function UndoIcon() {
  return (
    <BaseIcon>
      <path d="M5.5 4.5 2.5 7.5l3 3" />
      <path d="M2.5 7.5h7a3.5 3.5 0 0 1 0 7H8" />
    </BaseIcon>
  );
}

export function RedoIcon() {
  return (
    <BaseIcon>
      <path d="M10.5 4.5 13.5 7.5l-3 3" />
      <path d="M13.5 7.5h-7a3.5 3.5 0 0 0 0 7H8" />
    </BaseIcon>
  );
}

export function HighlightIcon() {
  return (
    <BaseIcon>
      <path d="m10.5 2.5 3 3-6.5 6.5H4v-3l6.5-6.5Z" />
      <path d="m8.8 4.2 3 3" />
    </BaseIcon>
  );
}

export function ClearFormatIcon() {
  return (
    <BaseIcon>
      <path d="M4.5 3.5h8" />
      <path d="M8.5 3.5 6.8 12.5" />
      <path d="m2.5 2.5 11 11" />
    </BaseIcon>
  );
}

export function AlignLeftIcon() {
  return (
    <BaseIcon>
      <path d="M2.5 3.5h11" />
      <path d="M2.5 6.5h7.5" />
      <path d="M2.5 9.5h11" />
      <path d="M2.5 12.5h7.5" />
    </BaseIcon>
  );
}

export function AlignCenterIcon() {
  return (
    <BaseIcon>
      <path d="M2.5 3.5h11" />
      <path d="M4.25 6.5h7.5" />
      <path d="M2.5 9.5h11" />
      <path d="M4.25 12.5h7.5" />
    </BaseIcon>
  );
}

export function AlignRightIcon() {
  return (
    <BaseIcon>
      <path d="M2.5 3.5h11" />
      <path d="M6 6.5h7.5" />
      <path d="M2.5 9.5h11" />
      <path d="M6 12.5h7.5" />
    </BaseIcon>
  );
}

export function AlignJustifyIcon() {
  return (
    <BaseIcon>
      <path d="M2.5 3.5h11" />
      <path d="M2.5 6.5h11" />
      <path d="M2.5 9.5h11" />
      <path d="M2.5 12.5h11" />
    </BaseIcon>
  );
}

export function ChecklistIcon() {
  return (
    <BaseIcon>
      <rect x="2" y="2.5" width="3.5" height="3.5" rx="0.6" />
      <path d="m2.8 4.3.7.7 1.3-1.4" strokeWidth="1.2" />
      <path d="M7.5 4.25h6" />
      <rect x="2" y="10" width="3.5" height="3.5" rx="0.6" />
      <path d="M7.5 11.75h6" />
    </BaseIcon>
  );
}

export function BulletListIcon() {
  return (
    <BaseIcon>
      <circle cx="3" cy="4" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="3" cy="8" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="3" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <path d="M6 4h7.5" />
      <path d="M6 8h7.5" />
      <path d="M6 12h7.5" />
    </BaseIcon>
  );
}

export function NumberedListIcon() {
  return (
    <BaseIcon>
      <path d="M2.2 3.2h1v2.6" strokeWidth="1.25" />
      <path d="M2 8.2c0-.6.5-1 1.1-1 .6 0 1 .4 1 .9 0 .4-.3.7-.8 1L2 10h2.2" strokeWidth="1.2" />
      <path d="M2.1 12h1.3c.4 0 .7.3.7.6s-.3.6-.7.6h-.7m.7 0c.5 0 .8.3.8.7s-.3.7-.8.7H2.1" strokeWidth="1.15" />
      <path d="M6.5 4h7" />
      <path d="M6.5 8h7" />
      <path d="M6.5 12h7" />
    </BaseIcon>
  );
}

export function LineSpacingIcon() {
  return (
    <BaseIcon>
      <path d="M3.5 3v10" />
      <path d="m2 4.5 1.5-1.5L5 4.5" />
      <path d="m2 11.5 1.5 1.5L5 11.5" />
      <path d="M7.5 4h6" />
      <path d="M7.5 8h6" />
      <path d="M7.5 12h6" />
    </BaseIcon>
  );
}

export function SearchIcon() {
  return (
    <BaseIcon>
      <circle cx="7" cy="7" r="4.25" />
      <path d="m10.2 10.2 3.3 3.3" />
    </BaseIcon>
  );
}

export function TableIcon() {
  return (
    <BaseIcon>
      <rect x="2" y="2.5" width="12" height="11" rx="1" />
      <path d="M2 6.2h12" />
      <path d="M2 9.8h12" />
      <path d="M6 2.5v11" />
      <path d="M10 2.5v11" />
    </BaseIcon>
  );
}

export function LinkIcon() {
  return (
    <BaseIcon>
      <path d="M6.5 9.5a3.5 3.5 0 0 0 5 0l2-2a3.5 3.5 0 0 0-5-5l-1 1" />
      <path d="M9.5 6.5a3.5 3.5 0 0 0-5 0l-2 2a3.5 3.5 0 0 0 5 5l1-1" />
    </BaseIcon>
  );
}

export function ImageIcon() {
  return (
    <BaseIcon>
      <rect x="2" y="2.5" width="12" height="11" rx="1.2" />
      <circle cx="5.5" cy="6" r="1.1" fill="currentColor" stroke="none" />
      <path d="m2.5 11.8 3.2-3.2 2.4 2.4 2.2-2.2 3.2 3" />
    </BaseIcon>
  );
}

export function QuoteIcon() {
  return (
    <BaseIcon>
      <path d="M3.5 5.5h3v3h-2a2 2 0 0 0 2 2" />
      <path d="M9.5 5.5h3v3h-2a2 2 0 0 0 2 2" />
    </BaseIcon>
  );
}

export function PageBreakIcon() {
  return (
    <BaseIcon>
      <path d="M3.5 2.5h9v3.5h-9z" />
      <path d="M2 8h2M6.5 8h3M12 8h2" />
      <path d="M3.5 10h9v3.5h-9z" />
    </BaseIcon>
  );
}

export function PageSetupIcon() {
  return (
    <BaseIcon>
      <path d="M4 2.5h5.5L12.5 5.5v8h-8.5z" />
      <path d="M9.5 2.5v3h3" />
      <path d="M6 8.5h4M6 11h4" />
    </BaseIcon>
  );
}

export function HeaderFooterIcon() {
  return (
    <BaseIcon>
      <rect x="3" y="2" width="10" height="12" rx="1" />
      <path d="M5 4.5h6" />
      <path d="M5 11.5h6" />
    </BaseIcon>
  );
}

export function SpellcheckIcon() {
  return (
    <BaseIcon>
      <path d="M2.5 9.5 5 3.5l2.5 6" />
      <path d="M3.2 7.8h3.6" />
      <path d="m8.5 11.5 1.8 1.8 3.2-3.8" />
    </BaseIcon>
  );
}

export function HorizontalRuleIcon() {
  return (
    <BaseIcon>
      <path d="M2.5 8h11" strokeWidth="1.8" />
      <path d="M4.5 4.5h7" opacity="0.4" />
      <path d="M4.5 11.5h7" opacity="0.4" />
    </BaseIcon>
  );
}

export function AutoCorrectIcon() {
  return (
    <BaseIcon>
      <path d="M9 2 4.5 8.5H8l-1 5.5 4.5-6.5H8z" />
    </BaseIcon>
  );
}
