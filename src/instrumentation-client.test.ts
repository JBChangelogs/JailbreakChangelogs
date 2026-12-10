import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { ModuleKind, transpileModule } from "typescript";

test("installation failures do not escape instrumentation", () => {
  const warnings: unknown[] = [];
  runInNewContext(
    transpileModule(
      readFileSync(
        new URL("./instrumentation-client.ts", import.meta.url),
        "utf8",
      ),
      { compilerOptions: { module: ModuleKind.CommonJS } },
    ).outputText,
    {
      exports: {},
      console: { warn: (...args: unknown[]) => warnings.push(args) },
      require: () => ({
        installTranslationResilience() {
          throw new Error("installation failed");
        },
      }),
    },
  );
  expect(warnings).toHaveLength(1);
});
