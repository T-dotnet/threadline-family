import type { Meta, StoryObj } from "@storybook/react-vite";
import { PagePreview } from "../page-preview";
import { familyAllChildrenLocation, locationHref } from "../../app/app-navigation";

const meta = { title: "Pages/Family sections", parameters: { layout: "fullscreen", role: "family" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const AllChildren: Story = { render: () => <PagePreview route={locationHref(familyAllChildrenLocation)} /> };
export const Home: Story = { render: () => <PagePreview route="#/family/patient-priya/overview" /> };
export const Understanding: Story = { name: "Your story", render: () => <PagePreview route="#/family/patient-priya/understanding" /> };
export const Assessment: Story = { render: () => <PagePreview route="#/family/patient-priya/evidence" /> };
export const PreviousResults: Story = { render: () => <PagePreview route="#/family/patient-priya/evidence/history" /> };
export const Priorities: Story = { render: () => <PagePreview route="#/family/patient-priya/priorities" /> };
export const Reviews: Story = { render: () => <PagePreview route="#/family/patient-priya/reviews" /> };
export const Messages: Story = { render: () => <PagePreview route="#/family/patient-priya/sharing/messages" /> };
export const Resources: Story = { render: () => <PagePreview route="#/family/patient-priya/resources" /> };
export const CareTeam: Story = { render: () => <PagePreview route="#/family/patient-priya/sharing/permissions" /> };
export const DocumentLocker: Story = { render: () => <PagePreview route="#/family/patient-priya/documents" /> };
export const Settings: Story = { render: () => <PagePreview route="#/settings" /> };
export const EmptyWorkspace: Story = { parameters: { empty: true }, render: () => <PagePreview route="#/home" /> };

export const NotificationSettings: Story = { render: () => <PagePreview route="#/settings/notifications" /> };
export const SecuritySettings: Story = { render: () => <PagePreview route="#/settings/security" /> };
export const Support: Story = { render: () => <PagePreview route="#/settings/support" /> };

export const AssessmentUnderstanding: Story = { name: "Understanding", render: () => <PagePreview route="#/family/patient-priya/measurements" /> };

export const LegalAndPolicies: Story = { render: () => <PagePreview route="#/settings/legal" /> };
export const ProfileSettings: Story = { render: () => <PagePreview route="#/settings/account" /> };
export const ConnectedProductSettings: Story = { render: () => <PagePreview route="#/settings/connections" /> };
export const CareTeamSettings: Story = { render: () => <PagePreview route="#/settings/permissions" /> };
