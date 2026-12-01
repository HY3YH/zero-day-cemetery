import type { ReactNode } from 'react';
import type { OfficialState } from '../types';

// Decorative inline SVG for Cemetery Overview. Every graphic here is aria-hidden
// presentation: the text on each grave is the record, and ornaments never add facts.

export function CrescentMoon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <path className="cem-moon-body" d="M60 22 A38 38 0 0 0 60 98 A48 48 0 0 1 60 22 Z"/>
      <circle className="cem-moon-crater" cx="31" cy="52" r="3.2"/>
      <circle className="cem-moon-crater" cx="29" cy="69" r="2.3"/>
      <circle className="cem-moon-crater" cx="38" cy="83" r="1.7"/>
    </svg>
  );
}

export function DeadTree({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 160 220" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M70 220 C73 196 71 172 75 150 C77 138 74 128 72 118 L86 118 C86 130 84 142 86 152 C89 174 90 198 96 220 Z"/>
      <path fill="currentColor" d="M54 220 C62 213 69 210 73 205 L91 205 C96 211 105 214 114 220 Z"/>
      <g fill="none" stroke="currentColor" strokeLinecap="round">
        <path strokeWidth="7" d="M78 124 C70 106 54 98 36 92"/>
        <path strokeWidth="4" d="M50 97 C42 86 38 76 37 62"/>
        <path strokeWidth="3" d="M36 92 C26 90 17 84 9 75"/>
        <path strokeWidth="2" d="M37 62 C33 56 33 49 36 42"/>
        <path strokeWidth="6.5" d="M82 122 C90 104 104 94 122 87"/>
        <path strokeWidth="3.5" d="M109 92 C117 82 123 71 125 58"/>
        <path strokeWidth="2.8" d="M122 87 C133 87 143 81 152 72"/>
        <path strokeWidth="1.8" d="M125 58 C128 52 133 48 139 45"/>
        <path strokeWidth="5" d="M80 122 C79 100 77 84 81 64"/>
        <path strokeWidth="2.6" d="M81 64 C75 52 68 46 60 40"/>
        <path strokeWidth="2.6" d="M81 66 C88 54 95 46 104 40"/>
        <path strokeWidth="1.8" d="M80 82 C86 76 90 70 90 61"/>
        <path strokeWidth="1.5" d="M60 40 C56 36 54 31 55 26"/>
        <path strokeWidth="1.5" d="M104 40 C108 35 109 30 108 24"/>
        <path strokeWidth="1.4" d="M9 75 C6 71 5 67 6 62"/>
        <path strokeWidth="1.4" d="M152 72 C156 69 158 65 158 60"/>
      </g>
    </svg>
  );
}

export function FriendlyGhost({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 72" aria-hidden="true" focusable="false">
      <path className="cem-ghost-body" d="M32 4 C17 4 8 16 8 31 V58 C8 61 10 62 12 60 L16 56 C18 54 20 54 22 56 L26 61 C28 63 30 63 32 61 L36 56 C38 54 40 54 42 56 L46 61 C48 63 50 63 52 61 L54 59 C55.5 57.5 56 58 56 60 V31 C56 16 47 4 32 4 Z"/>
      <ellipse className="cem-ghost-eye" cx="24.5" cy="30" rx="3.6" ry="4.8"/>
      <ellipse className="cem-ghost-eye" cx="39.5" cy="30" rx="3.6" ry="4.8"/>
      <circle className="cem-ghost-glint" cx="25.7" cy="28.2" r="1.2"/>
      <circle className="cem-ghost-glint" cx="40.7" cy="28.2" r="1.2"/>
      <ellipse className="cem-ghost-blush" cx="18.5" cy="38.5" rx="3.2" ry="1.9"/>
      <ellipse className="cem-ghost-blush" cx="45.5" cy="38.5" rx="3.2" ry="1.9"/>
      <path className="cem-ghost-smile" d="M27.5 39 Q32 43.5 36.5 39"/>
    </svg>
  );
}

/** Small headstone outline used as the legend summary icon. */
export function TombGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 20V10a6 6 0 0 1 12 0v10"/>
      <path d="M4 20h16M10 11h4M12 9v5"/>
    </svg>
  );
}

function Crack() {
  // Percent coordinates: the crack enters at the arch, clears the priority badge, then runs down the right margin.
  const main = 'M64 1.4 L68.5 2.4 L73 2.9 L78 4.6 L83 5.2 L88 7 L92.4 9.2 L96.2 12.5 L95.8 17 L97.5 22 L96.4 27.5 L97.7 33 L96.6 38 L97.5 43';
  return (
    <svg className="tomb-crack" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
      <path className="tomb-crack-glow" d={main} vectorEffect="non-scaling-stroke"/>
      <path className="tomb-crack-line" d={main} vectorEffect="non-scaling-stroke"/>
      <path className="tomb-crack-line tomb-crack-branch" d="M95.8 17 L98.6 19.4 M96.4 27.5 L98.8 30.2" vectorEffect="non-scaling-stroke"/>
      <path className="tomb-crack-core" d={main} vectorEffect="non-scaling-stroke"/>
    </svg>
  );
}

function Lantern() {
  // Hangs from an iron bracket fixed to the stone's left edge.
  return (
    <>
      <span className="tomb-lantern-glow"/>
      <svg className="tomb-lantern" viewBox="0 0 40 64" focusable="false">
        <rect className="tomb-iron-fill" x="32.5" y="3" width="4.5" height="10" rx="1.2"/>
        <path className="tomb-iron" d="M34 8 H14" strokeWidth="2.4" strokeLinecap="round" fill="none"/>
        <path className="tomb-iron" d="M25 8 C25 12 28 14.5 32 13.5" strokeWidth="1.4" strokeLinecap="round" fill="none"/>
        <circle className="tomb-iron" cx="14" cy="11.4" r="2.6" strokeWidth="1.8" fill="none"/>
        <path className="tomb-iron-fill" d="M5 20 H23 L19.4 14 H8.6 Z"/>
        <rect className="tomb-lantern-glass" x="6" y="20" width="16" height="23" rx="2"/>
        <ellipse className="tomb-lantern-flame" cx="14" cy="32" rx="3" ry="5"/>
        <path className="tomb-iron" d="M10.5 20 V43 M17.5 20 V43" strokeWidth="1.1" fill="none"/>
        <rect className="tomb-iron" x="6" y="20" width="16" height="23" rx="2" strokeWidth="1.9" fill="none"/>
        <path className="tomb-iron-fill" d="M4 43 H24 L21.4 47.6 H6.6 Z"/>
      </svg>
    </>
  );
}

function Shovel() {
  return (
    <svg className="tomb-shovel" viewBox="0 0 36 160" focusable="false">
      <path className="tomb-wood-dark" d="M10 7 H26" strokeWidth="4.4" strokeLinecap="round" fill="none"/>
      <path className="tomb-wood-dark" d="M18 8 V17" strokeWidth="3.6" strokeLinecap="round" fill="none"/>
      <path className="tomb-wood" d="M18 15 V112" strokeWidth="4.2" strokeLinecap="round" fill="none"/>
      <path className="tomb-wood-light" d="M16.8 22 V106" strokeWidth="1.1" strokeLinecap="round" fill="none"/>
      <rect className="tomb-steel-dark" x="14.4" y="108" width="7.2" height="8.5" rx="1.3"/>
      <path className="tomb-steel" d="M8.5 116.5 Q18 111 27.5 116.5 L26.4 142 Q18 157 9.6 142 Z"/>
      <path className="tomb-steel-light" d="M12.6 120 L13.2 140" strokeWidth="1.4" strokeLinecap="round" fill="none"/>
      <path className="tomb-dirt" d="M0 160 C4 148 11 143 18 144 C25 143 32 148 36 160 Z"/>
      <path className="tomb-dirt-light" d="M7 152 C11 148 15 147.5 19 148.5" strokeWidth="1.4" strokeLinecap="round" fill="none"/>
    </svg>
  );
}

function MossBase({ heavy = false }: { heavy?: boolean }) {
  return (
    <svg className={heavy ? 'tomb-moss tomb-moss-heavy' : 'tomb-moss'} viewBox="0 0 100 20" preserveAspectRatio="none" focusable="false">
      <path className="tomb-moss-dark" d="M0 20 V15 C5 12 9 15 14 12 C19 9 24 13 30 11 C36 9 40 13 46 12 C52 11 57 14 63 11 C69 8 74 12 80 11 C86 10 91 14 96 12 C98 11 99 13 100 14 V20 Z"/>
      <path className="tomb-moss-light" d="M0 20 V18 C6 16 10 18 16 16 C22 14 27 17 33 16 C40 15 44 18 50 16.5 C57 15 62 18 69 16 C75 14.5 80 17 87 16 C92 15.5 96 17 100 17.5 V20 Z"/>
    </svg>
  );
}

function Lichen() {
  return (
    <svg className="tomb-lichen" viewBox="0 0 60 40" focusable="false">
      <circle cx="8" cy="30" r="5" className="tomb-moss-dark"/>
      <circle cx="16" cy="24" r="3.6" className="tomb-moss-light"/>
      <circle cx="11" cy="20" r="2.4" className="tomb-moss-dark"/>
      <circle cx="22" cy="31" r="2" className="tomb-moss-light"/>
      <circle cx="4" cy="22" r="2.2" className="tomb-moss-light"/>
    </svg>
  );
}

function Flowers() {
  return (
    <svg className="tomb-flowers" viewBox="0 0 120 34" focusable="false">
      <g className="tomb-stem" fill="none" strokeWidth="1.4" strokeLinecap="round">
        <path d="M22 34 C22 26 20 20 18 14"/>
        <path d="M40 34 C40 27 42 21 44 16"/>
        <path d="M60 34 C60 26 60 18 60 10"/>
        <path d="M80 34 C80 27 78 22 76 17"/>
        <path d="M98 34 C98 27 100 21 102 15"/>
        <path d="M30 34 C29 30 27 28 24 27 M70 34 C71 30 73 28 76 27 M90 34 C89 31 87 29 85 28"/>
      </g>
      <g className="tomb-petal">
        <circle cx="18" cy="11" r="2.6"/><circle cx="15.2" cy="13.6" r="2.6"/><circle cx="20.8" cy="13.6" r="2.6"/><circle cx="16.4" cy="16.6" r="2.6"/><circle cx="19.6" cy="16.6" r="2.6"/>
        <circle cx="60" cy="7" r="2.9"/><circle cx="57" cy="9.8" r="2.9"/><circle cx="63" cy="9.8" r="2.9"/><circle cx="58.2" cy="13.2" r="2.9"/><circle cx="61.8" cy="13.2" r="2.9"/>
        <circle cx="102" cy="12" r="2.5"/><circle cx="99.4" cy="14.4" r="2.5"/><circle cx="104.6" cy="14.4" r="2.5"/><circle cx="100.4" cy="17.2" r="2.5"/><circle cx="103.6" cy="17.2" r="2.5"/>
      </g>
      <g className="tomb-petal-rose">
        <path d="M44 16 C40 15 40 9 44 8 C48 9 48 15 44 16 Z"/>
        <path d="M76 17 C72 16 72 10 76 9 C80 10 80 16 76 17 Z"/>
      </g>
      <g className="tomb-petal-heart">
        <circle cx="18" cy="14" r="1.6"/><circle cx="60" cy="10.6" r="1.8"/><circle cx="102" cy="15" r="1.5"/>
      </g>
    </svg>
  );
}

function DisturbedSoil() {
  return (
    <svg className="tomb-soil" viewBox="0 0 100 24" preserveAspectRatio="none" focusable="false">
      <path className="tomb-soil-dark" d="M0 24 C6 15 13 11 22 12.5 C29 7 38 8.5 46 9.5 C53 4.5 63 6.5 71 9 C79 7.5 88 11 94 15.5 C97 18 99 21 100 24 Z"/>
      <path className="tomb-soil-mid" d="M8 24 C12 18 18 16 25 17 C31 13 39 14 45 15 C52 11 60 12.5 66 15 C73 13.5 81 16 87 20 L90 24 Z"/>
      <ellipse className="tomb-soil-clump" cx="28" cy="12" rx="4" ry="2.4"/>
      <ellipse className="tomb-soil-clump" cx="57" cy="8" rx="3.4" ry="2"/>
      <ellipse className="tomb-soil-clump" cx="80" cy="11.5" rx="3" ry="1.8"/>
      <ellipse className="tomb-soil-stone" cx="40" cy="12.5" rx="1.8" ry="1.3"/>
      <ellipse className="tomb-soil-stone" cx="70" cy="10.5" rx="1.5" ry="1.1"/>
      <path className="tomb-soil-crack" d="M47 10 L50 14 L48 17 L52 21" fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke"/>
    </svg>
  );
}

const ORNAMENTS: Record<OfficialState, () => ReactNode> = {
  KNOWN_EXPLOITED: () => <><Crack/><span className="tomb-embers"><i/><i/></span></>,
  CRITICAL: () => <span className="tomb-toxic"/>,
  WATCHLIST: () => <Lantern/>,
  REMEDIATION_IN_PROGRESS: () => <Shovel/>,
  REMEDIATED: () => <><Lichen/><MossBase/><Flowers/></>,
  REOPENED: () => <><span className="tomb-mist"/><DisturbedSoil/></>,
  DORMANT: () => <><Lichen/><MossBase heavy/></>,
};

/** Per-state decoration layered onto a grave. Purely presentational. */
export function GraveOrnament({ state }: { state: OfficialState }) {
  return <span className="tomb-ornaments" aria-hidden="true">{ORNAMENTS[state]()}</span>;
}

function MiniStone({ dim = false }: { dim?: boolean }) {
  return <path className={dim ? 'legend-stone legend-stone-dim' : 'legend-stone'} d="M13 40 V20 A11 11 0 0 1 35 20 V40 Z"/>;
}

const LEGEND_ICONS: Record<OfficialState, () => ReactNode> = {
  KNOWN_EXPLOITED: () => (
    <>
      <ellipse className="legend-ember-glow" cx="24" cy="41" rx="15" ry="4"/>
      <MiniStone/>
      <path className="legend-crack" d="M27 10 L29.5 15 L27.5 19 L31 24 L29 29"/>
      <path className="legend-crack-core" d="M27 10 L29.5 15 L27.5 19 L31 24 L29 29"/>
      <circle className="legend-ember" cx="11" cy="33" r="1.3"/>
      <circle className="legend-ember" cx="38" cy="29" r="1.1"/>
    </>
  ),
  CRITICAL: () => (
    <>
      <ellipse className="legend-toxic-glow" cx="24" cy="15" rx="17" ry="9"/>
      <MiniStone/>
      <path className="legend-toxic-rim" d="M13 22 V20 A11 11 0 0 1 35 20 V22"/>
    </>
  ),
  WATCHLIST: () => (
    <>
      <circle className="legend-lantern-glow" cx="9" cy="22" r="8"/>
      <MiniStone/>
      <path className="legend-iron" d="M9 13 H15"/>
      <rect className="legend-lantern" x="5.5" y="16" width="7" height="10" rx="1.2"/>
      <path className="legend-iron" d="M5 16 H13 M5.5 26 H12.5"/>
    </>
  ),
  REMEDIATION_IN_PROGRESS: () => (
    <>
      <MiniStone/>
      <path className="legend-wood" d="M38 12 L36 34 M35.5 12 H40.5"/>
      <path className="legend-steel" d="M33.5 34 Q36 32.5 38.5 34.2 L38 40 Q35.6 43 33.6 39.6 Z"/>
      <path className="legend-dirt" d="M30 44 C32 39.5 41 39.5 44 44 Z"/>
    </>
  ),
  REMEDIATED: () => (
    <>
      <ellipse className="legend-soft-light" cx="24" cy="13" rx="14" ry="8"/>
      <MiniStone/>
      <path className="legend-moss" d="M13 40 V36 C16 34 19 36 22 34.5 C26 33 30 35.5 35 34 V40 Z"/>
      <circle className="legend-petal" cx="17" cy="40" r="2.2"/><circle className="legend-petal" cx="24" cy="41" r="2.4"/><circle className="legend-petal" cx="31" cy="40" r="2.2"/>
      <circle className="legend-petal-heart" cx="17" cy="40" r="0.9"/><circle className="legend-petal-heart" cx="24" cy="41" r="1"/><circle className="legend-petal-heart" cx="31" cy="40" r="0.9"/>
    </>
  ),
  REOPENED: () => (
    <>
      <ellipse className="legend-mist" cx="24" cy="38" rx="19" ry="7"/>
      <MiniStone/>
      <path className="legend-soil" d="M8 45 C11 38 17 37 21 38.5 C25 35.5 31 36.5 34 38.5 C37 37.5 41 40 42 45 Z"/>
      <circle className="legend-pebble" cx="18" cy="39.5" r="1.4"/><circle className="legend-pebble" cx="30" cy="38.4" r="1.1"/>
    </>
  ),
  DORMANT: () => (
    <>
      <MiniStone dim/>
      <path className="legend-moss" d="M13 40 V34.5 C16 32.5 20 35 23 33 C27 31 31 34.5 35 32.5 V40 Z"/>
      <circle className="legend-moss" cx="15.5" cy="24" r="2.2"/>
      <circle className="legend-moss" cx="17.6" cy="20.6" r="1.3"/>
    </>
  ),
};

/** Miniature of a grave ornament for the "How to read a grave" legend. */
export function StateOrnamentIcon({ state }: { state: OfficialState }) {
  return (
    <svg className="legend-icon" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {LEGEND_ICONS[state]()}
    </svg>
  );
}
