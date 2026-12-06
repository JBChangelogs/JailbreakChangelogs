import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { ModuleKind, transpileModule } from "typescript";
import { canOverrideExperiments } from "@/utils/api/experiments";
import { cn } from "@/lib/utils";
import { DialogScrollBody } from "@/components/ui/dialog";

test("owners get an Experiments link in the mobile drawer", () => {
  const actions: string[] = [];
  // Isolate the drawer from the header's network and authentication effects.
  const source = readFileSync(new URL("./Header.tsx", import.meta.url), "utf8");
  const drawer = source.slice(
    source.indexOf("const MobileDrawer ="),
    source.indexOf("export default function Header("),
  );
  const component = runInNewContext(
    transpileModule(drawer, {
      compilerOptions: { module: ModuleKind.CommonJS, jsx: 4 },
    }).outputText + ";MobileDrawer;",
    {
      exports: {},
      require: () => jsxRuntime,
      memo: React.memo,
      useCallback: (callback: unknown) => callback,
      useSyncExternalStore: () => "",
      cn,
      DialogScrollBody,
      useAuthContext: () => ({ setLoginModal() {} }),
      usePathname: () => "/seasons",
      getNavigationHref: () => "/seasons",
      navigationSections: [],
      Link: ({
        href,
        children,
      }: {
        href: string;
        children: React.ReactNode;
      }) => <a href={href}>{children}</a>,
      UserAvatar: () => null,
      Icon: () => null,
      ExperimentOverridesBadge: () => null,
      canOverrideExperiments,
      openReportIssue: () => actions.push("report"),
    },
  );

  for (const flag of ["is_owner", "regular"]) {
    const props = {
      userData: {
        id: "1",
        username: "Player",
        roblox_id: "2",
        flags: [{ flag, enabled: true }],
      },
      onClose: () => actions.push("close"),
      onLogout: () => actions.push("logout"),
      unreadMessageCount: 0,
    };
    const markup = renderToStaticMarkup(React.createElement(component, props));
    expect(markup.includes("Experiments")).toBe(flag === "is_owner");
    for (const removed of [
      "Owner tools",
      "Realtime connection",
      "Generate UTM Link",
    ]) {
      expect(markup).not.toContain(removed);
    }
    for (const action of [
      "Settings",
      "My Reports",
      "Report an Issue",
      "Logout",
    ]) {
      expect(markup).toContain(action);
    }
    expect(markup.indexOf("Report an Issue")).toBeGreaterThan(
      markup.indexOf("My Reports"),
    );
    function activateReport(node: React.ReactNode): void {
      React.Children.forEach(node, (child) => {
        if (
          !React.isValidElement<{
            children?: React.ReactNode;
            onClick?: () => void;
          }>(child)
        )
          return;
        if (
          child.type === "button" &&
          renderToStaticMarkup(child).includes("Report an Issue")
        ) {
          child.props.onClick!();
        } else {
          activateReport(child.props.children);
        }
      });
    }
    actions.length = 0;
    activateReport(component.type(props));
    expect(actions).toEqual(["close", "report"]);
  }
});
