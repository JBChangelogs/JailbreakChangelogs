"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTheme } from "@/contexts/ThemeContext";
import { useAuthContext } from "@/contexts/AuthContext";
import { getJbclToken } from "@/utils/auth/sessionToken";
import { getDevToken } from "@/utils/api/apiDevToken";

const runnerOrigin = "https://runner.jailbreakchangelogs.com";

export default function JailbreakRunner() {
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
  );
}
