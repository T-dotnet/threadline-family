import type { Meta, StoryObj } from "@storybook/react-vite";
import { ButtonLink } from "../../ui/button";
import { FamilySectionLabel, FamilySurface } from "../../ui/family/surface";
import { SectionHeading } from "../../ui/section";
import reference from "../../ui/family/reference.json";

const meta = { title: "Start here/Master library", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const groups = [
  ["Foundations", "Live semantic tokens, palette, typography, spacing, sizing, corners, shadows and motion."],
  ["Controls", "Button and ButtonLink variants; icon buttons; text, date, search, select and multiline fields; checkbox, radio and question choices."],
  ["Content", "Page and section headings, section labels, surface tones, divider lists, data pairs, original record metadata and narratives."],
  ["Interaction", "Native and inline disclosures, protected editing dialogs, progress indicators, notices and save feedback."],
  ["Family compositions", "Shared summary, note prompt, action tiles, document dropzone, connection choices and navigation controls."],
  ["Pages", "The real app router with isolated synthetic records: Home, Your story, Assessment, Priorities, Reviews, Messages, Resources, Care team, Document Locker and Settings."],
];
export const StartHere: Story = { render: () => <div className="mx-auto max-w-5xl space-y-8"><header><FamilySectionLabel>Port 5195 · family workspace</FamilySectionLabel><h1 className="font-serif text-4xl font-light text-heading">One token and component library.</h1><p className="mt-4 max-w-prose leading-7 text-text-secondary">This catalogue imports the same masters and CSS as the family app. Update a master once and its consumers follow. The examples use isolated synthetic records.</p><div className="mt-6"><ButtonLink href="http://127.0.0.1:5195/?view=family#/family/ux-client-anika/overview" variant="primary">Open the family app</ButtonLink></div></header><FamilySurface tone="mint"><SectionHeading level={2}>Start with the masters.</SectionHeading><ol className="mt-5 list-decimal space-y-3 pl-5 text-sm leading-7 text-text-secondary"><li>Choose an existing token or component before adding a new presentation rule.</li><li>Import controls from <code>src/ui</code> and family compositions from <code>src/ui/family</code>.</li><li>Use component props for variants, states and actions. Keep data, permissions and saving behavior in the caller.</li><li>Add the real variant to this catalogue and validate the page at desktop and mobile sizes.</li></ol></FamilySurface><div className="grid gap-6 md:grid-cols-2">{groups.map(([title, body]) => <FamilySurface key={title} padding="compact"><SectionHeading level={3}>{title}</SectionHeading><p className="mt-4 text-sm leading-7 text-text-secondary">{body}</p></FamilySurface>)}</div><section><SectionHeading level={2}>Design source and scope</SectionHeading><p className="mt-4 max-w-prose text-sm leading-7 text-text-secondary">The selected family presentation retains the owner-supplied Navigator reference <code>{reference.commit.slice(0, 8)}</code>. Monitor owns these components independently. This catalogue documents presentation and interaction; it does not supply clinical content or change permissions. The family preview and its browser-local documents remain on port 5195.</p></section></div> };
