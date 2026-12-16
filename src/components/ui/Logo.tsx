export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#1967D2" />
      <rect x="7" y="9" width="18" height="14" rx="2.5" fill="none" stroke="#fff" strokeWidth="2" />
      <path d="M7 13h18" stroke="#fff" strokeWidth="2" />
      <circle cx="21" cy="19" r="3" fill="#FBBC04" />
    </svg>
  )
}

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <LogoMark size={28} />
      <span className="font-display text-[14px] font-semibold whitespace-nowrap text-ink">New Website Preview</span>
    </span>
  )
}
