import type { Meta, StoryObj } from "@storybook/react-vite";
import { SignIn } from "../app/SignIn";
import { PasswordRecovery } from "../app/PasswordRecovery";
import { AccountStatus } from "../app/AccountStatus";
import { LegalDocumentView } from "../app/LegalDocumentView";
import { ExternalCollection } from "../app/ExternalCollection";

const meta = { title: "Pages/Account and public", parameters: { layout: "fullscreen", role: "signed-out" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const SignInPage: Story = { render: () => <SignIn /> };
export const PasswordRecoveryPage: Story = { render: () => <PasswordRecovery /> };
export const PendingApproval: Story = { parameters: { role: "pending" }, render: () => <AccountStatus /> };
export const SuspendedAccount: Story = { parameters: { role: "suspended" }, render: () => <AccountStatus /> };
export const LegalAndPrivacy: Story = { render: () => <LegalDocumentView /> };
export const PrivacyPolicy: Story = { render: () => <LegalDocumentView policyKey="privacy_notice" /> };
export const CollectionUnavailable: Story = { render: () => <ExternalCollection token="synthetic-unavailable-preview" /> };
