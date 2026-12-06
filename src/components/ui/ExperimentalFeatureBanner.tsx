import { Icon } from "@/components/ui/IconWrapper";

interface ExperimentalFeatureBannerProps {
  className?: string;
}

export default function ExperimentalFeatureBanner({
  className = "",
}: ExperimentalFeatureBannerProps) {
  return (
    <div
      className={`bg-button-info/10 border-button-info mb-2 flex items-start gap-4 rounded-lg border px-4 py-3 shadow-sm ${className}`}
    >
      <div className="relative z-10">
        <span className="text-primary-text text-base font-bold">
          Experimental Feature
        </span>
        <p className="text-secondary-text mt-1 text-sm leading-normal">
          This feature is experimental and may be inaccurate or break. Report
          issues on{" "}
          <a
            href="https://discord.jailbreakchangelogs.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-text font-semibold underline transition-opacity hover:opacity-80"
          >
            <Icon
              icon="akar-icons:link-out"
              className="mr-1 inline-block h-4 w-4 align-text-bottom"
              aria-hidden="true"
            />
            our Discord
          </a>
          .
        </p>
      </div>
    </div>
  );
}
