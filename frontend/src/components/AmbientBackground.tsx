import { useEffect, useRef } from "react";
import gsap from "gsap";
import { prefersReducedMotion } from "../hooks/useGsapReveal";

interface AmbientBackgroundProps {
  quiet?: boolean;
}

export function AmbientBackground({ quiet = false }: AmbientBackgroundProps) {
  const container = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = container.current;
    if (!root || quiet || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      const blobs = root.querySelectorAll<HTMLElement>("[data-blob]");
      blobs.forEach((blob, index) => {
        gsap.to(blob, {
          x: index % 2 === 0 ? 60 : -55,
          y: index === 1 ? 48 : -44,
          scale: index === 0 ? 1.12 : 0.9,
          duration: 6 + index * 2,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      });
    }, root);

    return () => ctx.revert();
  }, [quiet]);

  return (
    <div
      ref={container}
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      aria-hidden="true"
    >
      <div
        data-blob
        className="absolute -top-24 right-1/4 h-[520px] w-[520px] rounded-full bg-tangerine/25 blur-3xl"
      />
      <div
        data-blob
        className="absolute -right-20 top-1/3 h-[440px] w-[440px] rounded-full bg-cobalt/25 blur-3xl"
      />
      <div
        data-blob
        className="absolute -bottom-10 -left-24 h-[500px] w-[500px] rounded-full bg-mint/25 blur-3xl"
      />
    </div>
  );
}
