import { useId } from 'react';

export function NullCapMark({ size = 26 }: { size?: number }) {
  const maskId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="128" height="128">
          <rect x="0" y="0" width="128" height="128" fill="#ffffff" />
          <g transform="rotate(-45 64 64)">
            <rect x="-24" y="51" width="176" height="26" fill="#000000" />
          </g>
        </mask>
      </defs>
      <circle cx="64" cy="64" r="32" stroke="currentColor" strokeWidth="15" mask={`url(#${maskId})`} />
      <g transform="rotate(-45 64 64)">
        <rect x="13" y="59.5" width="102" height="9" fill="#0099ff" />
      </g>
    </svg>
  );
}
