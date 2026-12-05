import type { Preview } from "@storybook/react-vite";
import { StoryDemoProvider } from "../.storybook/demo";
import { UiThemeProvider } from "../src/ui/ui-theme";
import "../src/styles.css";

const preview: Preview = {
  parameters: {
    layout: "padded",
    controls: { expanded: true },
    options: { storySort: { order: ["Start here", "Foundations", "Components", "Patterns", "Pages"] } },
    docs: { toc: true },
    a11y: { test: "todo" },
    backgrounds: { options: { workspace: { name: "Workspace", value: "var(--color-workspace-bg)" }, white: { name: "White", value: "var(--color-surface)" } } },
  },
  initialGlobals: { backgrounds: { value: "workspace" } },
  decorators: [(Story, context) => <StoryDemoProvider key={context.id} role="family" empty={context.parameters.empty ?? false} familyActivity sharingActivity referenceSummary={context.parameters.familySummary ?? true}><UiThemeProvider value="family"><div className="family-ui-scope" style={{ minWidth: 0, padding: context.parameters.layout === "fullscreen" ? 0 : 16 }}><Story /></div></UiThemeProvider></StoryDemoProvider>],
};
export default preview;
