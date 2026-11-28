// The four short pictures of the Help page (Story 6.3, FR-12.1): drag, sliders, steps and the flat picture. Inline SVG drawn
// with theme tokens only (no colors of their own, no image file), decorative: every section says in words what its picture
// shows. They are never mirrored (the arrows and the sliders mean the same in both languages).

const frame = 'fill-surface stroke-border-strong';
const svg = 'h-auto w-40 max-w-full shrink-0';

function Base({ children, name }: { children: React.ReactNode; name: string }) {
  return (
    <svg viewBox="0 0 120 80" className={svg} aria-hidden="true" focusable="false" data-help-picture={name}>
      {children}
    </svg>
  );
}

/** A picture with a box in it, a curved arrow around it and a finger dot: drag to turn. */
export function DragPicture() {
  return (
    <Base name="drag">
      <rect x="4" y="4" width="112" height="72" rx="6" className={frame} strokeWidth="2" />
      <path d="M46 28 L60 20 L74 28 L74 46 L60 54 L46 46 Z" className="fill-selected stroke-text" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M60 20 L60 38 L46 46 M60 38 L74 46" className="fill-none stroke-text" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M26 58 C40 72 80 72 94 58" className="fill-none stroke-primary" strokeWidth="3" strokeLinecap="round" />
      <path d="M94 58 L86 57 M94 58 L92 66" className="fill-none stroke-primary" strokeWidth="3" strokeLinecap="round" />
      <circle cx="26" cy="58" r="5" className="fill-primary" />
    </Base>
  );
}

/** Three sliders, each with a track and a round handle at a different place. */
export function SlidersPicture() {
  return (
    <Base name="sliders">
      <rect x="4" y="4" width="112" height="72" rx="6" className={frame} strokeWidth="2" />
      {[
        [24, 40],
        [40, 78],
        [56, 56],
      ].map(([y, x]) => (
        <g key={y}>
          <line x1="18" y1={y} x2="102" y2={y} className="stroke-border-strong" strokeWidth="4" strokeLinecap="round" />
          <line x1="18" y1={y} x2={x} y2={y} className="stroke-primary" strokeWidth="4" strokeLinecap="round" />
          <circle cx={x} cy={y} r="7" className="fill-surface stroke-primary" strokeWidth="3" />
        </g>
      ))}
    </Base>
  );
}

/** Back and Next as two buttons with arrows, and three dots for the steps. */
export function StepsPicture() {
  return (
    <Base name="steps">
      <rect x="4" y="4" width="112" height="72" rx="6" className={frame} strokeWidth="2" />
      <rect x="14" y="40" width="40" height="26" rx="6" className="fill-surface stroke-border-strong" strokeWidth="2" />
      <path d="M40 53 L28 53 M33 47 L27 53 L33 59" className="fill-none stroke-text" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="66" y="40" width="40" height="26" rx="6" className="fill-primary stroke-primary" strokeWidth="2" />
      <path d="M80 53 L92 53 M87 47 L93 53 L87 59" className="fill-none stroke-on-primary" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="46" cy="22" r="5" className="fill-primary" />
      <circle cx="60" cy="22" r="5" className="fill-surface stroke-border-strong" strokeWidth="2" />
      <circle cx="74" cy="22" r="5" className="fill-surface stroke-border-strong" strokeWidth="2" />
    </Base>
  );
}

/** A flat drawing of a box in a frame, with a short message bar above it. */
export function FlatPicture() {
  return (
    <Base name="flat">
      <rect x="4" y="4" width="112" height="72" rx="6" className={frame} strokeWidth="2" />
      <rect x="14" y="12" width="92" height="12" rx="4" className="fill-selected stroke-border-strong" strokeWidth="1.5" />
      <rect x="40" y="34" width="40" height="30" className="fill-surface stroke-text" strokeWidth="2" />
      <path d="M40 34 L52 28 L92 28 L80 34 M80 34 L80 64 L92 58 L92 28" className="fill-none stroke-text" strokeWidth="2" strokeLinejoin="round" />
    </Base>
  );
}
