import type { Confidence } from "@shared/types";

const STYLES: Record<Confidence, string> = {
  High: "bg-emerald-100 text-emerald-800 ring-emerald-300",
  Medium: "bg-amber-100 text-amber-800 ring-amber-300",
  Low: "bg-rose-100 text-rose-800 ring-rose-300",
};

export default function ConfidenceBadge({ level, score }: { level: Confidence; score: number }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${STYLES[level]}`}
    >
      {level} confidence · {score}/100
    </span>
  );
}
