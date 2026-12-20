// Living sky background. `mood` is purely presentational: it dulls the sky toward haze
// as the selected ground's air gets worse (see .sky-haze in globals.css).
export type SkyMood = "clear" | "haze" | "smog";

const CLOUDS = [
  { top: "6%", left: "-10%", w: "46vw", h: "15vw", d: "44s", o: 0.85 },
  { top: "22%", left: "48%", w: "52vw", h: "17vw", d: "58s", o: 0.7 },
  { top: "52%", left: "6%", w: "40vw", h: "13vw", d: "50s", o: 0.6 },
  { top: "74%", left: "56%", w: "44vw", h: "14vw", d: "64s", o: 0.55 },
];

export default function SkyBackdrop({ mood }: { mood: SkyMood }) {
  return (
    <div className="sky" data-mood={mood} aria-hidden="true">
      <div className="sky-layer sky-day" />
      <div className="sky-layer sky-night" />
      {CLOUDS.map((c, i) => (
        <span
          key={i}
          className="cloud"
          style={{
            top: c.top,
            left: c.left,
            width: c.w,
            height: c.h,
            animationDuration: c.d,
            animationDirection: i % 2 ? "alternate-reverse" : "alternate",
            opacity: c.o,
          }}
        />
      ))}
      <div className="sky-layer sky-haze" />
    </div>
  );
}
