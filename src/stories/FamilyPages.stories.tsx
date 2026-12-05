import type { Meta, StoryObj } from "@storybook/react-vite";
import { PagePreview } from "./page-preview";

const meta = { title: "Pages/Family", parameters: { layout: "fullscreen", role: "family" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Home: Story = { render: () => <PagePreview /> };
export const WithMessagesAndUpdates: Story = { parameters: { familyActivity: true }, render: () => <PagePreview /> };
export const QuestionnaireTask: Story = { parameters: { familyActivity: true }, render: () => <PagePreview route="#/family/patient-priya/evidence?request=storybook-family-follow-up" /> };
export const EmptyHome: Story = { parameters: { empty: true }, render: () => <PagePreview /> };
export const Story: Story = { render: () => <PagePreview route="#/family/patient-priya/story" /> };
export const Evidence: Story = { render: () => <PagePreview route="#/family/patient-priya/evidence" /> };
export const Sharing: Story = { render: () => <PagePreview route="#/family/patient-priya/sharing" /> };
export const Messages: Story = { parameters: { familyActivity: true }, render: () => <PagePreview route="#/family/patient-priya/sharing/messages" /> };
export const Resources: Story = { render: () => <PagePreview route="#/family/patient-priya/resources" /> };
export const ConnectedProducts: Story = { render: () => <PagePreview route="#/family/patient-priya/sharing/connections" /> };
export const CareTeamAndAccess: Story = { render: () => <PagePreview route="#/family/patient-priya/sharing/permissions" /> };
export const Settings: Story = { render: () => <PagePreview route="#/settings" /> };
export const NotificationSettings: Story = { render: () => <PagePreview route="#/settings/notifications" /> };
export const ConnectedProductSettings: Story = { render: () => <PagePreview route="#/settings/connections" /> };

export const Understanding: Story = { name: "Your story", parameters: { familyActivity: true }, render: () => <PagePreview route="#/family/patient-priya/understanding" /> };
export const Priorities: Story = { render: () => <PagePreview route="#/family/patient-priya/priorities" /> };
export const Reviews: Story = { parameters: { familyActivity: true }, render: () => <PagePreview route="#/family/patient-priya/reviews" /> };

export const AssessmentUnderstanding: Story = { name: "Understanding", render: () => <PagePreview route="#/family/patient-priya/measurements" /> };

export const EmptyAssessmentUnderstanding: Story = { name: "Understanding without results", parameters: { empty: true }, render: () => <PagePreview route="#/family/patient-priya/measurements" /> };
