import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState } from "react";
import { PageHeader, SectionHeading } from "../../ui/section";
import { FamilySectionLabel, FamilySurface } from "../../ui/family/surface";
import { designTokenGroups } from "../../ui/design-tokens";

const meta = { title: "Foundations/Master tokens", tags: ["autodocs"], parameters: { docs: { description: { component: "The live CSS custom properties consumed by the app. Values are read from the rendered family theme, so this catalogue follows token changes automatically." } } } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
type TokenKind = "color" | "length" | "font" | "shadow" | "motion";

function TokenExample({ name, label, kind }: { name: string; label: string; kind: TokenKind }) {
  const node = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState("");
  useEffect(() => { if (node.current) setValue(getComputedStyle(node.current).getPropertyValue(name).trim()); }, [name]);
  const cssValue = `var(${name})`;
  const fontStyle = name.includes("weight") ? { fontWeight: cssValue }
    : name.includes("leading") ? { lineHeight: cssValue }
    : name.includes("tracking") ? { letterSpacing: cssValue }
    : name.includes("text-") || name.includes("control-font") ? { fontSize: cssValue }
    : { fontFamily: cssValue };
  const isRadius = name.includes("radius") || name.includes("corner");
  return <div ref={node} className="min-w-0 space-y-3 rounded-control border border-divider bg-surface p-5">
    {kind === "color" ? <div aria-hidden="true" style={{ height: 64, background: cssValue, border: "1px solid var(--color-divider)", borderRadius: "var(--family-control-radius)" }} /> : null}
    {kind === "length" && !isRadius ? <div aria-hidden="true" className="flex min-h-10 items-end"><div style={{ width: cssValue, minWidth: 2, maxWidth: "100%", height: 16, background: "var(--color-primary)", borderRadius: "var(--family-control-radius)" }} /></div> : null}
    {kind === "length" && isRadius ? <div aria-hidden="true" style={{ width: 100, height: 64, background: "var(--color-primary-light)", border: "1px solid var(--color-primary)", borderRadius: cssValue }} /> : null}
    {kind === "font" ? <p className="break-words text-2xl text-heading" style={fontStyle}>Aa Bb Cc 0123</p> : null}
    {kind === "shadow" ? <div aria-hidden="true" className="m-4 h-12 rounded-control bg-surface" style={{ boxShadow: cssValue }} /> : null}
    {kind === "motion" ? <p className="text-sm text-text-secondary">Respects reduced motion preferences.</p> : null}
    <h3 className="text-sm font-medium text-heading">{label}</h3><code className="block break-all text-xs text-text-secondary">{name}</code><output className="block break-all text-xs text-text-secondary">{value || "Reading theme value…"}</output>
  </div>;
}
function TokenCatalog({ kind, groupName }: { kind?: TokenKind; groupName?: string }) {
  return <div className="space-y-10">{designTokenGroups.map(group => {
    const tokens = group.tokens.filter(token => (!kind || token.kind === kind) && (!groupName || group.title.toLowerCase().includes(groupName)));
    return tokens.length ? <section key={group.title} aria-label={group.title}><SectionHeading>{group.title}</SectionHeading><div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{tokens.map(token => <TokenExample key={token.name} {...token} />)}</div></section> : null;
  })}</div>;
}
export const AllTokens: Story = { render: () => <TokenCatalog /> };
export const Palette: Story = { render: () => <TokenCatalog kind="color" /> };
export const SpacingAndSizing: Story = { render: () => <TokenCatalog kind="length" /> };
export const Corners: Story = { render: () => <TokenCatalog groupName="radii" /> };
export const Fonts: Story = { render: () => <TokenCatalog kind="font" /> };
export const Shadows: Story = { render: () => <TokenCatalog kind="shadow" /> };
export const Motion: Story = { render: () => <TokenCatalog kind="motion" /> };
export const Typography: Story = { render: () => <div className="family-workspace" style={{ display: "block", minHeight: 0 }}><PageHeader title="A clear picture, together." context="Your family workspace" description="Fraunces for display headings. Inter for controls, sections and supporting text." /><SectionHeading>In your family's own words.</SectionHeading><SectionHeading level={3} className="mt-6">A shared section heading</SectionHeading><p className="mt-5 max-w-prose text-base leading-7 text-text-secondary">Everyday observations, shared summaries and original dates belong together. The same type and spacing roles appear in the app and this catalogue.</p><div className="mt-8"><FamilySectionLabel>Original dates and sources</FamilySectionLabel><p className="text-sm text-text-secondary">Supporting text remains readable on both white and mint surfaces.</p></div></div> };
export const Surfaces: Story = { render: () => <div className="grid gap-6 sm:grid-cols-3">{(["white", "mint", "cream"] as const).map(tone => <FamilySurface key={tone} tone={tone}><SectionHeading level={3}>{tone} surface.</SectionHeading><p className="mt-4 text-sm leading-7 text-text-secondary">One expressive corner, a clear heading and room for the family's words.</p></FamilySurface>)}</div> };
