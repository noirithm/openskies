import type { Confidence } from "@shared/types";

const STYLES: Record<Confidence, string> = {
  High: "text-go ring-go",
  Medium: "text-caution ring-caution",
  Low: "text-nogo ring-nogo",
};

export default function ConfidenceBadge({ level, score }: { level: Confidence; score: number }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-glass-strong px-3 py-1 text-xs font-semibold ring-1 ring-inset ${STYLES[level]}`}
    >
      {level} confidence · {score}/100
    </span>
  );
}
