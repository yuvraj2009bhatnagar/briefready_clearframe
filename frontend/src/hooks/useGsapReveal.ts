import { useEffect } from "react";
import type { RefObject } from "react";
import gsap from "gsap";

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Staggered entrance animation for hero elements and Smart Bento cards.
 * Automatically cleans up on unmount and respects prefers-reduced-motion.
 */
export function useGsapReveal(
  containerRef: RefObject<HTMLElement | null>,
  deps: unknown[] = [],
): void {
  useEffect(() => {
    const root = containerRef.current;
    if (!root || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      const heroItems = root.querySelectorAll("[data-gsap='hero']");
      if (heroItems.length) {
        gsap.fromTo(
          heroItems,
          { y: 36, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.75,
            stagger: 0.1,
            ease: "power3.out",
            clearProps: "transform,opacity",
          },
        );
      }

      const cards = root.querySelectorAll("[data-gsap='card']");
      if (cards.length) {
        gsap.fromTo(
          cards,
          { y: 34, scale: 0.95, opacity: 0 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.7,
            stagger: 0.08,
            delay: heroItems.length ? 0.18 : 0.04,
            ease: "back.out(1.2)",
            clearProps: "transform,opacity",
          },
        );
      }
    }, root);

    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
