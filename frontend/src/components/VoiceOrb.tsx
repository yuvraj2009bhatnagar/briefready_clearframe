import type { VoiceStatus } from "../types";

interface VoiceOrbProps {
  status: VoiceStatus;
  size?: "sm" | "lg";
}

export function VoiceOrb({ status, size = "lg" }: VoiceOrbProps) {
  const stageClass = `voice-stage--${status}`;
  const dimensions = size === "lg" ? "h-28 w-28" : "h-12 w-12";
  const halo = size === "lg" ? "-inset-4" : "-inset-1.5";
  const ring = size === "lg" ? "-inset-2" : "-inset-1";

  return (
    <div
      className={`relative grid place-items-center select-none ${dimensions} ${stageClass}`}
      aria-hidden="true"
    >
      <div
        className={`voice-halo absolute ${halo} rounded-full bg-gradient-to-tr from-cobalt/35 via-mint/25 to-tangerine/35 blur-xl`}
      />
      <div className={`voice-orb-ring absolute ${ring} opacity-80`} />
      <div className="voice-orb-core relative h-full w-full overflow-hidden">
        <div className="voice-orb-swirl absolute inset-0 rounded-full opacity-70 mix-blend-screen" />
        <div className="absolute left-3 top-2.5 h-1/3 w-1/2 rounded-full bg-white/40 blur-sm" />
      </div>
    </div>
  );
}
