import type { Preview } from "@storybook/react-vite";
import { StoryDemoProvider } from "./demo";
import "../src/styles.css";
import { PreviewToolbar } from "../src/ui/preview-toolbar";
import { ButtonLink } from "../src/ui/button";

const preview: Preview = {
  parameters: {
    layout: "padded",
    controls: { expanded: true },
    options: { storySort: { order: ["Foundations", "Components", "Patterns", "Pages"] } },
    backgrounds: { options: { workspace: { name: "Workspace", value: "var(--color-workspace-bg)" }, surface: { name: "Surface", value: "var(--color-surface)" } } },
    a11y: { test: "todo" },
    docs: { toc: true },
  },
  initialGlobals: { backgrounds: { value: "workspace" } },
  decorators: [(Story, context) => <><PreviewToolbar title="Shared masters for 5188" description={import.meta.env.VITE_COMPONENT_SOURCE}><ButtonLink href="http://127.0.0.1:5188/" variant="ghost">Open app preview</ButtonLink></PreviewToolbar><StoryDemoProvider key={context.id} role={context.parameters.role ?? "clinician"} empty={context.parameters.empty ?? false} familyActivity={context.parameters.familyActivity ?? false} sharingActivity={context.parameters.sharingActivity ?? false}><Story /></StoryDemoProvider></>],
};

export default preview;
