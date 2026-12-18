import type { Ground } from "@shared/types";

export default function GroundPicker({
  grounds,
  selected,
  max,
  onToggle,
}: {
  grounds: Ground[];
  selected: string[];
  max: number;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {grounds.map((g) => {
        const on = selected.includes(g.id);
        const blocked = !on && selected.length >= max;
        return (
          <button
            key={g.id}
            type="button"
            aria-pressed={on}
            disabled={blocked}
            onClick={() => onToggle(g.id)}
            className={`rounded-xl border p-3 text-left transition ${
              on
                ? "border-sky-600 bg-sky-50 ring-2 ring-sky-500"
                : "border-slate-200 bg-white hover:border-slate-400"
            } ${blocked ? "cursor-not-allowed opacity-40" : ""}`}
          >
            <p className="font-medium text-slate-900">{g.name}</p>
            <p className="text-xs text-slate-500">{g.area}</p>
          </button>
        );
      })}
    </div>
  );
}
