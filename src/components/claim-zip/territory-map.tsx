"use client";

import { useSeat } from "@/components/claim-zip/seat-context";
import { SEAT_COPY, type SeatStatus } from "@/lib/zip-seat";

/**
 * A drawing of ZIP code tiles, not a real map. The tiles around the middle one carry no status, no
 * place names and no grey, because grey means claimed. Only the middle tile ever takes a status
 * color, and only from the ledger's answer to this visitor's own check.
 */
const R = 46;
const W = Math.sqrt(3) * R;
const TINTS = ["#ede9fe", "#e0f2fe", "#f5f3ff", "#ecfeff", "#eef2ff"];

interface Tile {
  key: string;
  x: number;
  y: number;
  tint: string;
  pin: boolean;
}

const TILES: readonly Tile[] = [-2, -1, 0, 1, 2].flatMap((row) =>
  [-2, -1, 0, 1, 2].map((col) => ({
    key: `${row}:${col}`,
    x: 240 + (col + (row % 2 ? 0.5 : 0)) * W,
    y: 190 + row * R * 1.5,
    tint: TINTS[(row + 2 + (col + 2) * 2) % TINTS.length],
    pin: (row === -1 && col === -2) || (row === -2 && col === 1) || (row === 1 && col === 1) || (row === 2 && col === -1),
  })),
);

function hexPoints(cx: number, cy: number, r: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 180) * (60 * i - 30);
    return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
  }).join(" ");
}

function Pin({ x, y, scale, fill, stroke }: { x: number; y: number; scale: number; fill: string; stroke: string }) {
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale})`}>
      <path d="M0 14C-9 3 -12 -2 -12 -8a12 12 0 1 1 24 0C12 -2 9 3 0 14Z" fill={fill} stroke={stroke} strokeWidth="2" />
      <circle cx="0" cy="-8" r="4.5" fill={fill === "#ffffff" ? stroke : "#ffffff"} />
    </g>
  );
}

const CENTER: Readonly<Record<SeatStatus, { fill: string; stroke: string; pin: string; dash?: string }>> = {
  open: { fill: "#a7f3d0", stroke: "#047857", pin: "#047857" },
  claimed: { fill: "#94a3b8", stroke: "#334155", pin: "#334155" },
  not_open: { fill: "#ffffff", stroke: "#6d28d9", pin: "#6d28d9", dash: "7 5" },
};

const KEY: ReadonlyArray<[SeatStatus, string]> = [
  ["open", "border-emerald-700 bg-emerald-200"],
  ["claimed", "border-slate-700 bg-slate-400"],
  ["not_open", "border-dashed border-violet-700 bg-white"],
];

export function TerritoryMap() {
  const { seat } = useSeat();
  const center = seat ? CENTER[seat.status] : null;
  const where = seat ? `${seat.zip}${seat.city && seat.state ? ` · ${seat.city}, ${seat.state}` : ""}` : null;
  return (
    <figure className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <svg viewBox="0 0 480 380" className="h-auto w-full" aria-hidden="true" focusable="false">
        {TILES.map((tile) => (
          <polygon key={tile.key} points={hexPoints(tile.x, tile.y, R - 3)} fill={tile.tint} stroke="#c4b5fd" strokeWidth="1.5" />
        ))}
        {TILES.filter((tile) => tile.pin).map((tile) => (
          <Pin key={tile.key} x={tile.x} y={tile.y} scale={1} fill="#ffffff" stroke="#7c3aed" />
        ))}
        <polygon
          points={hexPoints(240, 190, R + 2)}
          fill={center?.fill ?? "#ffffff"}
          stroke={center?.stroke ?? "#6d28d9"}
          strokeWidth="4"
          strokeDasharray={center?.dash}
        />
        <Pin x={240} y={190} scale={1.7} fill={center?.pin ?? "#6d28d9"} stroke="#ffffff" />
      </svg>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-800" aria-label="What the colors mean">
        {KEY.map(([status, swatch]) => (
          <li key={status} className="flex items-center gap-2">
            <span aria-hidden className={`h-4 w-4 rounded border-2 ${swatch}`} />
            {SEAT_COPY[status].label}
          </li>
        ))}
      </ul>
      <figcaption className="mt-2 text-sm leading-6 text-slate-700">
        {seat && where ? (
          <>
            <strong className="text-slate-900">
              {where}: {SEAT_COPY[seat.status].label}.
            </strong>{" "}
            The tiles around it are a drawing, not real ZIP codes.
          </>
        ) : (
          "This is a drawing, not real ZIP codes. Check yours and its real status shows in the middle."
        )}
      </figcaption>
    </figure>
  );
}
