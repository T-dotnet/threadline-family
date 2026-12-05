import type { StorybookConfig } from "@storybook/react-vite";
import shared from "../.storybook/main.ts";

const config: StorybookConfig = {
  ...shared,
  stories: ["../src/stories/family-system/**/*.stories.@(ts|tsx)"],
  async viteFinal(config, options) {
    const result = shared.viteFinal ? await shared.viteFinal(config, options) : config;
    result.cacheDir = "/private/tmp/threadline-family-5195-storybook-vite-cache";
    result.define = { ...result.define, "import.meta.env.VITE_COMPONENT_SOURCE": JSON.stringify("Threadline Family 5195 · shared master library") };
    return result;
  },
};
export default config;
