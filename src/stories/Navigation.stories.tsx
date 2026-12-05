import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SectionNavigation } from "../ui/section-navigation";
import { SideMenuLayout } from "../ui/side-menu-layout";
import { PageHeader, Section, SectionContent, SectionHeader } from "../ui/section";

const meta = { title: "Components/Section navigation", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function NavigationExample({ mode }: { mode: "links" | "tabs" | "steps" }) {
  const [value, setValue] = useState("first");
  const items = [{ value: "first", label: "First section", href: "#first" }, { value: "second", label: "Second section", href: "#second" }, { value: "third", label: "Third section", href: "#third" }];
  return <div className="max-w-2xl"><SectionNavigation id={`example-${mode}`} label="Section" mode={mode} orientation={mode === "steps" ? "vertical" : "horizontal"} compactAt={mode === "steps" ? "lg" : undefined} panelId={mode === "tabs" ? "example-panel" : undefined} items={items} value={value} onChange={setValue} /><div id="example-panel" role={mode === "tabs" ? "tabpanel" : undefined} aria-labelledby={mode === "tabs" ? `example-${mode}-${value}` : undefined} tabIndex={mode === "tabs" ? 0 : undefined} className="py-6">Selected: {items.find((item) => item.value === value)?.label}</div></div>;
}
export const Links: Story = { render: () => <NavigationExample mode="links" /> };
export const Tabs: Story = { render: () => <NavigationExample mode="tabs" /> };
export const Steps: Story = { render: () => <NavigationExample mode="steps" /> };

function SideMenuExample() {
  const [value, setValue] = useState("profile");
  const items = [{ value: "profile", label: "Profile", href: "#/settings" }, { value: "notifications", label: "Notifications", href: "#/settings/notifications" }];
  return <SideMenuLayout title="Settings" groups={[{ label: "Account", items }]} value={value} onChange={setValue}>
    <PageHeader title={items.find((item) => item.value === value)?.label} description="The shared template used by Settings and Sharing." />
    <Section><SectionHeader heading="Section content" /><SectionContent>Each destination keeps the same menu, spacing, heading hierarchy and mobile selector.</SectionContent></Section>
  </SideMenuLayout>;
}
export const SharedSideMenu: Story = { render: () => <SideMenuExample /> };
