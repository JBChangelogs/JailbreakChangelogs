import { Icon } from "@/components/ui/IconWrapper";

interface VIPServerNoticeProps {
  className?: string;
}

export default function VIPServerNotice({
  className = "",
}: VIPServerNoticeProps) {
  return (
    <div
      className={`bg-button-info/10 border-button-info mb-2 flex items-start gap-4 rounded-lg border px-4 py-3 shadow-sm ${className}`}
    >
      <div className="relative z-10">
        <span className="text-primary-text text-base font-bold">
          Joining VIP servers
        </span>
        <p className="text-secondary-text mt-1 text-sm leading-normal">
          Open{" "}
          <a
            href="https://www.roblox.com/my/account#!/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-text font-semibold underline transition-opacity hover:opacity-80"
          >
            <Icon
              icon="akar-icons:link-out"
              className="mr-1 inline-block h-4 w-4 align-text-bottom"
              aria-hidden="true"
            />
            Roblox privacy settings
          </a>
          {" → "}
          <span className="text-primary-text font-semibold">
            Visibility &amp; private servers → Private servers
          </span>{" "}
          to review who can add you.
        </p>
        <p className="text-secondary-text mt-1 text-sm leading-normal">
          Users under 13 can only join friends&apos; private servers.
        </p>
      </div>
    </div>
  );
}
