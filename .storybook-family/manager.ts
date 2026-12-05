import { addons } from "storybook/manager-api";
import { create } from "storybook/theming";

addons.setConfig({ theme: create({ base: "light", brandTitle: "Threadline · Family components", brandUrl: "http://127.0.0.1:5195/?view=family", colorPrimary: "#0b4636", colorSecondary: "#108560", appBg: "#f5f7f6", appContentBg: "#f5f7f6", barBg: "#ffffff", textColor: "#1f2937", textMutedColor: "#52635d", fontBase: "Inter, sans-serif" }) });
