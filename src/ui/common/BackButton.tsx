import type { CSSProperties } from 'react';

interface BackButtonProps {
  onClick: () => void;
  label?: string;
  className?: string;
  style?: CSSProperties;
  ariaLabel?: string;
}

/**
 * Shared thumb-friendly Storybook `← Back` pill button used in the top-left
 * header of every modal, drawer, overlay, and sub-screen across Oddbit.
 */
export function BackButton({
  onClick,
  label = 'Back',
  className = '',
  style,
  ariaLabel,
}: BackButtonProps) {
  return (
    <button
      type="button"
      className={`oddbit-back-btn ${className}`.trim()}
      style={style}
      onClick={onClick}
      aria-label={ariaLabel ?? label}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M19 12H5" />
        <path d="M12 19l-7-7 7-7" />
      </svg>
      <span>{label}</span>
    </button>
  );
}
