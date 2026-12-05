import type { Meta, StoryObj } from "@storybook/react-vite";
import { FolderOpen, Plus } from "lucide-react";
import { Button } from "../../ui/button";
import { UiThemeProvider } from "../../ui/ui-theme";
import { FamilySectionLabel, FamilySurface } from "../../ui/family/surface";
import { EmptyState, PageHeader, Section, SectionContent, SectionHeader, SectionHeading, Divider, DividerList } from "../../ui/section";
import { LabelValue, LabelValueList } from "../../ui/label-value";
import { RecordHeading, RecordMetadata, RecordText } from "../../ui/record-timeline";

const meta = { title: "Components/Content and layout", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
const frame = { display: "block", minHeight: 0 };
export const PageHeaderMaster: Story = { render: () => <div className="family-workspace" style={frame}><PageHeader context="Your family workspace" title="Ready when you are." description="One shared header controls page type, supporting text and action spacing." actions={<Button><Plus className="size-4" aria-hidden="true" />Add a note</Button>} /></div> };
export const HeadingHierarchy: Story = { render: () => <div className="family-workspace space-y-8" style={frame}><FamilySectionLabel>Section label</FamilySectionLabel><SectionHeading>A section heading</SectionHeading><SectionHeading level={3}>A subsection heading</SectionHeading><RecordHeading>A record heading</RecordHeading><RecordText>Body text keeps original words and source detail readable.</RecordText><RecordMetadata>Family observation · 4 Dec 2026</RecordMetadata></div> };
export const SectionMaster: Story = { render: () => <Section><SectionHeader heading="A shared section" description="Header, actions and content use the same slots everywhere." actions={<Button variant="outline">View details</Button>} /><SectionContent><p className="text-sm text-text-secondary">The section uses one divider and the shared content rhythm.</p></SectionContent></Section> };
export const CompactSection: Story = { render: () => <Section><SectionHeader variant="compact" heading="A compact section" /><SectionContent variant="embedded"><RecordText>A compact section preserves heading hierarchy and body typography.</RecordText></SectionContent></Section> };
export const EmbeddedSection: Story = { render: () => <FamilySurface><SectionHeader variant="embedded" heading="Inside a surface" description="The same section slots can be embedded." /><SectionContent variant="flush"><RecordText>Content keeps its shared master typography.</RecordText></SectionContent></FamilySurface> };
export const SurfaceTones: Story = { render: () => <div className="grid gap-6 md:grid-cols-3">{(["white", "mint", "cream"] as const).map(tone => <FamilySurface key={tone} tone={tone}><FamilySectionLabel>{tone}</FamilySectionLabel><SectionHeading level={3}>A reusable surface</SectionHeading><p className="mt-4 text-sm leading-6 text-text-secondary">Use the tone and padding API to compose a section.</p></FamilySurface>)}</div> };
export const SurfacePadding: Story = { render: () => <div className="grid gap-6 md:grid-cols-3">{(["regular", "compact", "none"] as const).map(padding => <FamilySurface key={padding} padding={padding}><RecordHeading>{padding} padding</RecordHeading><RecordText>Spacing comes from the master.</RecordText></FamilySurface>)}</div> };
export const DataPairs: Story = { render: () => <LabelValueList><LabelValue label="Recorded by">Family member</LabelValue><LabelValue label="Original date" detail="Source dates remain attached to the record.">4 Dec 2026</LabelValue><LabelValue label="Stored on">This device</LabelValue><LabelValue label="Shared with" actions={<Button variant="link">View access</Button>}>Care team</LabelValue></LabelValueList> };
export const RecordList: Story = { render: () => <DividerList>{["An everyday observation", "Something that went well", "A shared care update"].map(title => <article key={title} className="py-5"><RecordHeading>{title}</RecordHeading><RecordMetadata className="mt-2">Synthetic example · 4 Dec 2026</RecordMetadata><RecordText className="mt-3">The same record title, metadata and narrative masters are used across the app.</RecordText></article>)}</DividerList> };
export const DividerMaster: Story = { render: () => <div className="space-y-6"><RecordText>One section of information.</RecordText><Divider /><RecordText>The next section of information.</RecordText></div> };
export const EmptyWithAction: Story = { render: () => <EmptyState icon={FolderOpen} title="No documents added yet" description="Your documents will appear here after you add them." action={<Button>Add a document</Button>} /> };
export const EmptyCompact: Story = { render: () => <EmptyState compact title="No earlier updates" description="Earlier updates remain available when they are recorded." /> };

export const FamilyTheme: Story = { render: () => <UiThemeProvider value="family"><FamilySurface tone="mint"><FamilySectionLabel>Family theme context</FamilySectionLabel><SectionHeading level={3}>One context for the app and its dialogs.</SectionHeading><div className="mt-5"><Button>Family action</Button></div></FamilySurface></UiThemeProvider> };

export const SectionHeadingPresentations: Story = { render: () => <div className="space-y-8">{(["ready", "tasks", "overview"] as const).map(presentation => <SectionHeading key={presentation} presentation={presentation}>{presentation} section heading</SectionHeading>)}</div> };
export const UploadSurfaceDensities: Story = { render: () => <FamilySurface tone="mint" padding="upload-frame"><FamilySurface padding="upload-content"><SectionHeading>Upload composition</SectionHeading><RecordText>Responsive spacing is owned by named surface densities.</RecordText></FamilySurface></FamilySurface> };
