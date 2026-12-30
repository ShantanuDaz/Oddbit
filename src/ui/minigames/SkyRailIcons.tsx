interface IconProps {
  size?: number;
}

export function MagnetIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 4v7a6 6 0 0 0 12 0V4" stroke="#EF4444" strokeWidth="4.2" strokeLinecap="butt" />
      <rect x="3.9" y="3" width="4.2" height="4" rx="0.8" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="0.9" />
      <rect x="15.9" y="3" width="4.2" height="4" rx="0.8" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="0.9" />
      <path d="M9.5 5.2h5" stroke="#FDE047" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function JetpackIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="4" width="6" height="12" rx="3" fill="#0EA5E9" stroke="#FFF8EC" strokeWidth="1.3" />
      <rect x="13" y="4" width="6" height="12" rx="3" fill="#0EA5E9" stroke="#FFF8EC" strokeWidth="1.3" />
      <rect x="4.5" y="8.5" width="15" height="3" rx="1" fill="#F59E0B" />
      <path d="M8 16.5L6.5 21.5L9.5 19L8 16.5Z" fill="#FB923C" />
      <path d="M16 16.5L14.5 21.5L17.5 19L16 16.5Z" fill="#FDE047" />
    </svg>
  );
}

export function SpringBootsIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 15.5h12v2.5H6z" stroke="#FACC15" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M7.5 20.5h9" stroke="#EAB308" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M6.5 5.5h6v4.5l5 1.5c1 .3 1.5 1.1 1.5 2V14H6.5V5.5Z" fill="#10B981" stroke="#065F46" strokeWidth="1.3" strokeLinejoin="round" />
      <rect x="6" y="12.5" width="13.5" height="2.2" rx="1" fill="#F8FAFC" />
    </svg>
  );
}

export function Multiplier2xIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#FBBF24" stroke="#B45309" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="7.5" fill="#F59E0B" />
      <text x="12" y="15.5" textAnchor="middle" fill="#FFFFFF" stroke="#0F2942" strokeWidth="1.1" paintOrder="stroke" fontSize="10.5" fontWeight="900" fontFamily="system-ui, sans-serif">
        2×
      </text>
    </svg>
  );
}
