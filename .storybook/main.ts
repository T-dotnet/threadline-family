import type { StorybookConfig } from "@storybook/react-vite";
import { fileURLToPath } from "node:url";
import { realpathSync } from "node:fs";
import { execFileSync } from "node:child_process";

const sourceRoot = fileURLToPath(new URL("..", import.meta.url));
function sourceLabel(args: string[], fallback: string) {
  try {
    return execFileSync("git", args, { cwd: sourceRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || fallback;
  } catch {
    return fallback;
  }
}
const revision = sourceLabel(["rev-parse", "--short", "HEAD"], "snapshot");
const branch = sourceLabel(["branch", "--show-current"], "local-source");

const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  stories: ["../src/stories/**/*.stories.@(ts|tsx)"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  staticDirs: ["../public", { from: "../public/icons", to: "/" }],
  core: { disableTelemetry: true },
  previewHead: (head) => `${head}<link rel="icon" href="/icons/favicon.ico" sizes="48x48" />`,
  managerHead: (head) => `${head}<link rel="icon" href="/icons/favicon.ico" sizes="48x48" />`,
  async viteFinal(config) {
    const inheritedAliases = config.resolve?.alias ?? [];
    config.envDir = false;
    config.cacheDir = "/private/tmp/threadline-5188-storybook-vite-cache";
    config.define = {
      ...config.define,
      "import.meta.env.MODE": JSON.stringify("test"),
      "import.meta.env.VITE_COMPONENT_SOURCE": JSON.stringify(`5188 · ${branch}@${revision} · working checkout`),
      "import.meta.env.VITE_THREAD_CHAPTERS": JSON.stringify("true"),
      "import.meta.env.VITE_NAVIGATOR_IMPORT_ENABLED": JSON.stringify("false"),
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(""),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(""),
    };
    config.resolve = {
      ...config.resolve,
      alias: [
        { find: /^(?:.*\/)?use-demo(?:\.tsx)?$/, replacement: fileURLToPath(new URL("./demo.tsx", import.meta.url)) },
        { find: /^(?:.*\/)?lib\/supabase(?:\.ts)?$/, replacement: fileURLToPath(new URL("./supabase.ts", import.meta.url)) },
        ...(Array.isArray(inheritedAliases) ? inheritedAliases : Object.entries(inheritedAliases).map(([find, replacement]) => ({ find, replacement }))),
      ],
      dedupe: ["react", "react-dom"],
    };
    config.server = {
      ...config.server,
      fs: {
        ...config.server?.fs,
        allow: [...(config.server?.fs?.allow ?? []), fileURLToPath(new URL("..", import.meta.url)), realpathSync(new URL("../node_modules", import.meta.url))],
      },
    };
    // Vite 8 serves direct script entries through /@fs; keep the Storybook runtime
    // available in development as well as in the generated static catalogue.
    const mockerRuntime = fileURLToPath(import.meta.resolve("storybook/internal/mocking-utils/mocker-runtime"));
    config.plugins = [...(config.plugins ?? []), {
      name: "threadline-storybook-runtime-url",
      transformIndexHtml: {
        order: "post",
        handler: (html) => html.replace('src="/vite-inject-mocker-entry.js"', `src="/@fs/${mockerRuntime}"`),
      },
    }];
    return config;
  },
};

export default config;
