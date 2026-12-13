# threadline-family

Use isolated synthetic environments and separate branches. Keep the accepted demonstrator, its tag, Worker and curated data frozen. Never run write-capable live tests against showcase accounts. Read the [freeze and resumed development scope](AGENT-GUIDE.md#expert-demonstrator-freeze) before changes. No new release or expert engagement is implied.

This repository is independent from `Threadline-Org/snap5` and `Threadline-Org/threadline-navigator`. Treat both as read-only references. Do not copy source, instrument wording, assets, or data unless permission and the source commit are recorded in `docs/governance/IP_PROVENANCE.md`.

Clinical content must be versioned and approved. Do not invent instrument wording, scoring, thresholds, schedules, growth references, diagnoses, treatment advice, or causal claims.

Evaluate every feature and architecture decision against the exact five strategic pillars: Story First, Radical Simplicity, Embedded Science, Seamless Thread, and Connected Ecosystem. Preserve standalone operation, independent infrastructure, synthetic-only restrictions, clinical governance, licensing controls and IP provenance.

Do not use Yonder as a reference. Use the Threadline Style Guide, semantic tokens and approved components. Keep the immediate task visible and secondary detail accessible. Never use em dashes.

For Family UI, follow the [selected Home, Priorities, Document Locker, All Children and shared modal decisions](AGENT-GUIDE.md#local-family-home-reference-4-december-2026). Preserve the selected preview.

Apply the [full governance, research, phase reporting and simplicity requirements](AGENT-GUIDE.md) for the affected work.

Run the Vitest suite, `node --test test/phase0.test.mjs`, `node scripts/validate-phase0.mjs`, TypeScript checking and the production build before committing governance or foundation changes. Do not use bare `node --test`: it incorrectly discovers Vitest TypeScript suites and the credentialed live-auth utility.
