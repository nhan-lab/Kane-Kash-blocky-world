type IconProps = { size?: number };

export function IconHeart({ size = 28 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path fill="currentColor" d="M7 4h4v2h2V4h4v2h2v4h-2v2h-2v2h-2v2h-2v-2H9v-2H7v-2H5V6h2V4z" />
    </svg>
  );
}

export function IconCoin({ size = 28 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" fill="#FFC93C" />
      <rect x="8" y="8" width="8" height="8" fill="#17171F" />
    </svg>
  );
}

export function IconWood({ size = 28 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect x="3" y="10" width="18" height="5" fill="currentColor" />
      <rect x="6" y="8" width="4" height="9" fill="#6B4226" />
    </svg>
  );
}

export function IconStone({ size = 28 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect x="5" y="9" width="12" height="9" fill="currentColor" />
      <rect x="8" y="5" width="8" height="6" fill="currentColor" />
    </svg>
  );
}

export function IconBerry({ size = 28 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect x="8" y="8" width="8" height="10" fill="currentColor" />
      <rect x="11" y="4" width="2" height="5" fill="#1FBE7A" />
    </svg>
  );
}

export function IconPlay({ size = 32 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path fill="currentColor" d="M7 4h3v16H7zM10 7h3v10h-3zM13 10h4v4h-4z" />
    </svg>
  );
}

export function IconJump({ size = 32 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path fill="currentColor" d="M10 4h4v4h4v4h-4v8h-4v-8H6V8h4V4z" />
    </svg>
  );
}

export function IconBonk({ size = 32 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path fill="currentColor" d="M4 14h8v3H4zM10 6h3v12h-3zM13 4h6v4h-6z" />
    </svg>
  );
}

export function IconHome({ size = 26 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path fill="currentColor" d="M4 12h16v8H4zM7 8h10v4H7zM10 4h4v4h-4z" />
    </svg>
  );
}

export function IconMute({ on, size = 26 }: { on: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z" />
      {on ? <path fill="#FF2D8A" d="M16 7h3v3h3v4h-3v3h-3v-3h-1v-4h1z" /> : <path fill="currentColor" d="M16 8h2v2h2v4h-2v2h-2v-2h-2v-4h2z" />}
    </svg>
  );
}

export function IconPause({ size = 26 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path fill="currentColor" d="M6 4h4v16H6zM14 4h4v16h-4z" />
    </svg>
  );
}
