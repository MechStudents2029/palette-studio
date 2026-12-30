import { useId } from "react";
import { HARMONY_META, type Showcase } from "../engine/showcase";

/** Standalone vector artwork; the same SVG is rendered on screen and downloaded. */
export default function Poster(props: { showcase: Showcase; title: string; miniature?: boolean }) {
  const { showcase: s, title, miniature = false } = props;
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [a, b, c, d] = s.colors;
  const clip = "poster-" + id;
  return (
    <svg
      className={miniature ? "poster poster-mini" : "poster"}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 600 440"
      width="600"
      height="440"
      role={miniature ? undefined : "img"}
      aria-hidden={miniature ? true : undefined}
      aria-label={miniature ? undefined : title + ", " + HARMONY_META[s.harmony].label + " palette poster"}
      focusable="false"
    >
      <defs>
        <clipPath id={clip}>
          <path d="M166 340V190a134 134 0 0 1 268 0v150Z" />
        </clipPath>
      </defs>
      <rect width="600" height="440" fill={s.bg.hex} />
      <text x="30" y="36" fill={s.ink.hex} fontFamily="monospace" fontSize="12" letterSpacing="2">PALETTE STUDIO</text>
      <text x="570" y="36" textAnchor="end" fill={s.ink.hex} fontFamily="monospace" fontSize="12" letterSpacing="1">{HARMONY_META[s.harmony].label.toUpperCase()}</text>
      <path d="M30 50H570" stroke={s.ink.hex} strokeOpacity=".3" />

      <circle cx="443" cy="155" r="83" fill={c.hex} />
      <g className="poster-art">
        <path d="M112 340V202a134 134 0 0 1 268 0v138Z" fill={a.hex} />
        <g transform="translate(-54 12)">
          <g clipPath={"url(#" + clip + ")"}>
            {[150, 174, 198, 222, 246, 270, 294, 318].map((y, i) => (
              <path key={y} d={"M150 " + y + "C220 " + (y - 36) + " 300 " + (y + 36) + " 450 " + (y - 8)} fill="none" stroke={i % 2 ? c.hex : s.bg.hex} strokeWidth="3" opacity=".65" />
            ))}
          </g>
        </g>
        <circle cx="383" cy="246" r="94" fill={b.hex} />
        <path d="M289 246a94 94 0 0 0 188 0Z" fill={d.hex} />
        <circle cx="383" cy="246" r="47" fill={s.bg.hex} />
        <circle cx="383" cy="246" r="28" fill={a.hex} />
        <path d="M58 340a54 54 0 0 1 108 0Z" fill={d.hex} />
        <path d="M476 340V270a38 38 0 0 1 76 0v70Z" fill={c.hex} />
        <g fill={s.ink.hex} opacity=".65">
          {[0, 1, 2].flatMap((row) => [0, 1, 2, 3].map((col) => (
            <circle key={row + "-" + col} cx={62 + col * 13} cy={82 + row * 13} r="2" />
          )))}
        </g>
      </g>
      <path d="M30 340H570" stroke={s.ink.hex} strokeOpacity=".3" />
      <text x="30" y="389" fill={s.ink.hex} fontFamily="Georgia, serif" fontSize="43" fontStyle="italic" letterSpacing="-1">{title}</text>
      <g>
        {s.colors.map((color, i) => (
          <g key={i}>
            <rect x={30 + i * 136} y="408" width="132" height="12" rx="2" fill={color.hex} />
          </g>
        ))}
      </g>
    </svg>
  );
}
