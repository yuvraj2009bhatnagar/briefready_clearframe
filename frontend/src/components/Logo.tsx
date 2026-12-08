import briefReadyLogo from "../assets/BriefReady.png";

interface LogoProps {
  compact?: boolean;
  onClick?: () => void;
}

export function Logo({ compact = false, onClick }: LogoProps) {
  const content = (
    <span className="flex items-center gap-2.5 sm:gap-3">
      <img
        src={briefReadyLogo}
        alt="BriefReady logo"
        className="h-10 w-10 rounded-2xl object-cover shadow-md ring-1 ring-ink/10"
      />
      {!compact && (
        <span className="hidden font-headline text-base font-extrabold tracking-tight text-ink sm:inline sm:text-lg">
          BriefReady
        </span>
      )}
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex shrink-0 items-center rounded-full pr-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
        aria-label="BriefReady home"
      >
        {content}
      </button>
    );
  }

  return content;
}
