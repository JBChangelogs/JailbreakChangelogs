"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTheme } from "@/contexts/ThemeContext";
import { useAuthContext } from "@/contexts/AuthContext";
import { getJbclToken } from "@/utils/auth/sessionToken";
import { getDevToken } from "@/utils/api/apiDevToken";
import NotFoundIllustration from "@/components/ui/NotFoundIllustration";
import Link from "next/link";
import Breadcrumb from "@/components/Layout/Breadcrumb";
import { Icon } from "@/components/ui/IconWrapper";
import { Button } from "@/components/ui/button";

const runnerOrigin = "https://runner.jailbreakchangelogs.com";

interface NotFoundViewProps {
  eyebrow?: string;
  title?: string;
  description?: string;
  homeHref?: string;
  homeLabel?: string;
  showGoBack?: boolean;
  showBreadcrumb?: boolean;
}

export default function NotFoundView({
  eyebrow = "404 error",
  title = "Page not found",
  description = "Sorry, the page you are looking for doesn't exist. Here are some helpful links:",
  homeHref = "/",
  homeLabel = "Take me home",
  showGoBack = true,
  showBreadcrumb = false,
}: NotFoundViewProps) {
  const { theme, customTheme } = useTheme();
  const { isAuthenticated } = useAuthContext();
  const { isDevEnv, injectedToken } = getDevToken();
  const token = isAuthenticated
    ? (getJbclToken() ?? (isDevEnv ? (injectedToken ?? null) : null))
    : null;
  const runnerRef = useRef<HTMLIFrameElement>(null);
  const [initialTheme] = useState(theme);
  const postTheme = useCallback(() => {
    runnerRef.current?.contentWindow?.postMessage(
      { type: "jbcl-theme", theme, customTheme },
      runnerOrigin,
    );
  }, [theme, customTheme]);
  useEffect(postTheme, [postTheme]);
  const postAuth = useCallback(() => {
    runnerRef.current?.contentWindow?.postMessage(
      { type: "jbcl-auth", token },
      runnerOrigin,
    );
  }, [token]);
  useEffect(postAuth, [postAuth]);

  return (
    <section className="bg-primary-bg">
      <div className="container mx-auto flex min-h-[calc(100vh-8rem)] flex-col justify-center px-6 py-12">
        {showBreadcrumb && <Breadcrumb />}

        <div className="flex flex-col lg:flex-row lg:items-center lg:gap-12">
          <div className="w-full lg:w-1/2">
            <p className="text-secondary-text text-sm font-medium">{eyebrow}</p>
            <h1 className="text-primary-text mt-3 text-2xl font-semibold md:text-3xl">
              {title}
            </h1>
            <p className="text-secondary-text mt-4">{description}</p>

            <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row">
              {showGoBack && (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => window.history.back()}
                  className="w-full sm:w-auto"
                >
                  <Icon
                    icon="heroicons-outline:arrow-left"
                    className="h-5 w-5"
                  />
                  <span>Go back</span>
                </Button>
              )}

              <Button
                variant="default"
                size="md"
                asChild
                className="w-full sm:w-auto"
              >
                <Link href={homeHref}>
                  <Icon icon="heroicons-outline:home" className="h-5 w-5" />
                  {homeLabel}
                </Link>
              </Button>
            </div>
          </div>

          <div className="relative order-first mb-6 w-full max-w-48 lg:order-last lg:mb-0 lg:w-1/2 lg:max-w-none">
            <NotFoundIllustration
              className="w-full max-w-lg lg:mx-auto"
              alt="404 Error Illustration"
              width={500}
              height={400}
            />
          </div>
        </div>

        <div className="mt-8">
          <p className="text-primary-text text-sm font-medium">
            Bored? Play while you&apos;re here.
          </p>
          <p className="text-secondary-text mt-1 text-xs">
            Click or tap the game first. Space / ↑ to jump, ↓ to duck.
          </p>
          <iframe
            ref={runnerRef}
            src={`${runnerOrigin}/iframe?theme=${encodeURIComponent(initialTheme)}`}
            aria-label="Jailbreak Runner"
            className="mt-3 h-[220px] w-full rounded-lg border-0"
            onLoad={() => {
              postTheme();
              postAuth();
            }}
          />
        </div>
      </div>
    </section>
  );
}
