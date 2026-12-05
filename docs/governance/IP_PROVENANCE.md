# IP provenance register

Purpose: document independent development and source use. This register does not determine legal ownership or licence validity.

## Specification sources

| Asset | Origin | Version | Use | Permission status |
|---|---|---|---|---|
| Specification pack under `docs/specification` | User-supplied Threadline product discovery pack | 26 Nov 2026 v0.1, hashes in manifest | Requirements and Phase 0 source | Supplied for this project; owner review pending |
| New Monitor Phase 0 documents | Independent synthesis from supplied pack and read-only source audit | 26 Nov 2026 | Project governance and planning | New work in this repository |
| Foundations and Reference Pack v0.2 | User-supplied Threadline consolidated handoff | 26 Nov 2026 v0.2 | Additive discovery history under `docs/foundations/v0.2` | Supplied for this private project; files preserved without replacing active engineering documents |

## Reference repositories

| Repository | Commit | Use in Phase 0 | Source reuse status |
|---|---|---|---|
| `Threadline-Org/snap5` | `079e79c76f46754f20a1031b6401da73daa06a64` | Read-only technical and instrument audit | No source copied |
| `Threadline-Org/threadline-navigator` | `692f4468edccf83340d978d9978218a675465763` | Read-only evidence, UI, and integration audit | Owner authorised selective Threadline UI reuse on 26 Nov 2026; each implemented port still requires a destination row |

Neither repository contained a repository-level licence file in the inspected tree. Organisation access does not by itself establish the scope of reuse for Monitor.

## Foundations v0.2 original references

| Asset | SHA-256 | Rights and repository treatment |
|---|---|---|
| Dundee Model 2015 PDF | `e566ed2ad79682efabe203ddc8ed6301aee08d49032fc13d4fcff30c9766ffd4` | Published under CC BY 4.0; committed as Scientific Foundation with attribution |
| ADMiRE clinical pathway 2024 PDF | `d5d57f2c44da4d77368500ccb3c5c506d00df42e4658ead4b230050ccb760921` | Published under CC BY 4.0; committed as Clinical Reference with attribution |
| ADMiRE digital platform 2026 PDF | `83f78d9e07e9f730a024b861826a0c256bb5d97bfbbf24798cff4feda385d3bf` | Published under CC BY 4.0; committed as Functional Benchmark with attribution; no software or UI copied |
| Historical Monitor specification v0.5 DOCX | `42a242beeb102e9f03364462f86aa2ab141242f5d61ea265f95e09e1d11aa404` | Threadline-supplied historical concept; committed unchanged; not an active build specification |
| Integrated MBC concept v0.4 PPTX | `4f80edc8bb5bcf7ad0fb06919919e391927f8bf76dcfa075d1ba0aaa9d5a38df` | Threadline-supplied strategy reference; committed unchanged; integrations remain unverified |
| Navigator Beta v0.1 overview PDF | `12f29cc580166ad4cc9c17ccffb6b445d34e783093a7062c0e2b64900ababd82` | Threadline-supplied product snapshot; committed unchanged; current code remains the implementation reference |
| Priya Assessment Evidence Report sample v5 PDF | `bc8499d18cec2c38515d28d38be609c6d3af8fd06838ae64077429e4a0738fac` | Not committed pending confirmation of private-repository storage rights for included historical SNAP-IV wording; retained in the supplied archive only |

The Priya report remains outside GitHub in restricted local source storage at `C:\Users\olive\Downloads\Threadline_Monitor_Foundations_v0.2.zip`. Its synthetic status and reproduction rights have not yet been confirmed. Application fixtures use independently written synthetic structures and do not reproduce its instrument wording.

The Threadline Style Guide at `https://threadline-nav-5-4a.vercel.app/style-guide` was inspected read-only on 26 Nov 2026. No Yonder source, screenshots, or assets were obtained or inspected.

## Audited source paths

| Repository | Path | Blob SHA | Purpose |
|---|---|---|---|
| snap5 | `package.json` | `1ef518a19a3dc52d32a8892d1f439407a3b457bc` | Stack |
| snap5 | `wrangler.jsonc` | `0fa1ad7def272d2a0bb784e138c71db512b17aad` | Worker topology |
| snap5 | `src/instrument/types.ts` | `6ecf3292b399f9da8d9acd6f54f646484f51c564` | Instrument shape |
| snap5 | `src/instrument/load.ts` | `e7c90f3ab7f4b455502034259d43aad8ba95b653` | Version validation |
| snap5 | `supabase/seed/instruments/swan.interim.json` | `40752ea899102c735c6969fccccd9d80b6a4144c` | Active SWAN content metadata |
| snap5 | `docs/sources/SWAN_INSTRUMENT_SOURCE.md` | `9a93849161a1c6db2039ac99d3f1c5f028e30b50` | Rights and source status |
| snap5 | `worker/parent-api.ts` | `84dcfa9d5d0153b4a64d1e75745c9cb290555415` | Collection API patterns |
| snap5 | `worker/sharing-api.ts` | `f77d0c1fa90b9ad0acd45ec3e6f386a5a672d523` | Scoped sharing patterns |
| snap5 | `worker/clinician-api.ts` | `2f835d2b2da439c4102d3fef5825442e527aea3b` | Clinician access patterns |
| snap5 | `worker/report/data.ts` | `b94f15089d51e1d19cbbe0d01ab00b80ce32c006` | Deterministic domain means |
| navigator | `packages/ui/README.md` | `398d3b2ad4c19d03064f1cd99f7aa4c7f256b1ea` | UI package boundary |
| navigator | `packages/ui/src/theme.css` | `9c6c694f013ef51d1713fc29c2cb6e8981490608` | Design tokens |
| navigator | `packages/ui/src/button.tsx` | `18d0172604c07bed8592cf913a43d409a3b68967` | Atomic component candidate |
| navigator | `packages/ui/src/card.tsx` | `1b52f7aaf93be3ea20d4a44169d9783f22fd7f66` | Atomic component candidate |
| navigator | `packages/ui/src/question-option.tsx` | `0dcd0fb2c786deb4f2d16b0c488e7e82239fa5bb` | Collection interaction candidate |
| navigator | `packages/ui/src/button-styles.ts` | `2b0cca5502658f1e0357148026beffb4d55c9f4f` | Button visual contract |
| navigator | `packages/ui/src/input.tsx` | `3048520037073c96c1c3e9d741a12cb893ae4afa` | Form input candidate |
| navigator | `packages/ui/src/label.tsx` | `c55ed515769b61135d7eda42bed7b08efae91449` | Form label candidate |
| navigator | `packages/ui/src/select.tsx` | `71d8159bd9683fe4eb53f0835bd29f92f11ed67d` | Select candidate |
| navigator | `packages/ui/src/textarea.tsx` | `e2660a528f483f89ae6051c53f9ad908214af2ef` | Textarea candidate |
| navigator | `packages/ui/src/badge.tsx` | `48270563584115c25c650fdd358af96b7c2cb3f4` | Badge variants |
| navigator | `packages/ui/src/page.tsx` | `6f24e4820e65d485e8ee68d3fd73c714ab6bdc1b` | Page container and header candidate |
| navigator | `packages/ui/src/typography.tsx` | `e4f7874b87e055aa181f20479a091896cbb371ba` | Typography candidate |
| navigator | `packages/ui/src/tabs.tsx` | `29741eabebc888d72b9ddd4b96e4a09dce660519` | Accessible tabs candidate |
| navigator | `packages/ui/src/modal.tsx` | `c72b681665183da304a69c0e128c5728d52478fd` | Accessible modal candidate |
| navigator | `packages/ui/src/surface-panel.tsx` | `4bab59f47cd876a5ef249bbb59de48a059d0a417` | Asymmetric feature surface candidate |
| navigator | `apps/storybook/.storybook/stories/Foundations.stories.tsx` | `4a3154e928e3c658dfacbe3c6f5348b1fae5027e` | Token and Lucide icon story audit |
| navigator | `apps/storybook/.storybook/stories/components/UI/StyleGuideComponents.stories.tsx` | `c514da6eab62057cc51a07a1cd75310964df0946` | Shared primitive states and interaction audit |
| navigator | `apps/storybook/.storybook/preview.tsx` | `4059dbdfe602d4df1c45dc1b1639c27a9d9f07b2` | Theme, viewport, and accessibility configuration audit |
| navigator | `apps/navigator/src/lib/outputs/evidence-model.ts` | `0f35679fb745b0db957b69e02b24a280950806d4` | Evidence structure |
| navigator | `apps/navigator/docs/plan/02-assessment-package.md` | `0bf0e369e98835caaf2605d9095f656b4114cdcd` | Package and sealing model |
| navigator | `apps/navigator/docs/plan/03-evidence-data-model.md` | `646689f31716bdeb39d7ccc05d48b2e72fdcf215` | Provenance and version semantics |
| navigator | `apps/navigator/src/lib/healthlink/builder.ts` | `ffc4c7dc54441c9931873250b882dbe1f445231d` | Provisional integration audit |

## Rules for future reuse

Before incorporating any reference asset, add a row with repository, path, commit, blob hash, author or owner, licence or written permission, intended purpose, modifications, implementing author, and date. Preserve dependency licence notices. Do not copy third-party instrument wording, research text, images, fonts, or design archives without rights review.

## Implemented Phase 1 adaptations

| Destination | Reference origin | Source identity | Adaptation and permission |
|---|---|---|---|
| `src/ui/theme.css` | Navigator `packages/ui/src/theme.css` | commit `692f4468`, blob `9c6c694f013ef51d1713fc29c2cb6e8981490608` | Threadline-owned semantic tokens adapted for Vite; live Style Guide primary `#108560` overrides the pinned value; owner authorised on 26 Nov 2026 |
| `src/ui/button.tsx` | Navigator `packages/ui/src/button.tsx` | commit `692f4468`, blob `18d0172604c07bed8592cf913a43d409a3b68967` | Presentational primitive adapted without Navigator application dependencies; owner authorised on 26 Nov 2026 |
| `src/ui/card.tsx` | Navigator `packages/ui/src/card.tsx` | commit `692f4468`, blob `1b52f7aaf93be3ea20d4a44169d9783f22fd7f66` | Presentational primitive adapted to the live Style Guide's restrained elevation and radius rules; owner authorised on 26 Nov 2026 |
| `src/ui/input.tsx` | Navigator `packages/ui/src/input.tsx` | commit `692f4468`, blob `3048520037073c96c1c3e9d741a12cb893ae4afa` | Input styling and state conventions adapted without Navigator application dependencies; owner authorised on 26 Nov 2026 |
| `src/ui/badge.tsx` | Navigator `packages/ui/src/badge.tsx` | commit `692f4468`, blob `48270563584115c25c650fdd358af96b7c2cb3f4` | Semantic badge variants adapted for Monitor status labels; owner authorised on 26 Nov 2026 |
| `worker/index.ts`, `worker/demo-page.ts`, `worker/demo-rate-limiter.ts` | SNAP-5 private demonstration gate | commit `079e79c7`, `worker/index.ts` blob `4a54840dac4dad87bf8e22ad4631c1d65383d2f2` | Threadline technical approach independently adapted for the Monitor name, cookie, domain, CSP and separate Durable Object; owner directed use of the established approach on 26 Nov 2026. Monitor-specific HMAC form tokens and browser compatibility tests are new implementation work |

Phase 1 authentication, RLS schema, audit functions, import contracts, application shells, synthetic fixtures, test scripts, and deployment documentation are new Monitor implementation work based on the approved product requirements. No Navigator application architecture, Yonder asset, live SNAP-5 account, patient data, or proprietary instrument wording was copied.

## Implemented Phase 2 sources

| Destination | Reference origin | Source identity | Use and permission boundary |
|---|---|---|---|
| `src/data/instruments/swan.ts`, seeded definition in `20261126000200_phase2_measurement_engine.sql` | SNAP-5 interim SWAN seed | `Threadline-Org/snap5` commit `079e79c7`; seed blob `40752ea899102c735c6969fccccd9d80b6a4144c` | Verbatim 18-item PhenX PX121502 content, seven anchors, domain mapping and short citation reused for the private synthetic demonstrator under owner authorisation. Content hash `de0b805c121089661c98ecf5148a04cfff89d1364fd748dbf8920d873aea93e0`. Wider distribution permission remains open |
| `src/domain/instrument.ts` and Phase 2 database schema | SNAP-5 portable instrument shape and scoring boundary | types blob `6ecf3292b399f9da8d9acd6f54f646484f51c564`; source-note blob `9a93849161a1c6db2039ac99d3f1c5f028e30b50` | Independently implemented universal engine supporting multiple response types, explicit missing states, eligible informants, versioned scoring and provenance. No SNAP-5 application code copied |
| `src/app/MeasurementPanel.tsx` | Approved Threadline interaction system | Navigator commit `692f4468`; audited primitives and live Style Guide | New Monitor composition using the existing authorised button, card, badge, colour, typography and progressive-disclosure patterns. No Navigator application architecture copied |

The interim SWAN source record states that PhenX protocol 121502 is freely available and reports permission is not required for use, while retaining `© Dr. James Swanson`. Threadline owner approval covers this private synthetic demonstrator. This register does not conclude that broader commercial distribution or adapted presentation is licensed.

## Implemented Phase 2.1 sources

| Destination | Reference origin | Source identity | Use and permission boundary |
|---|---|---|---|
| `instrument_catalogue` and `instrument_licensing_records` seed data | User-supplied Instrument Library and Measurement Governance Specification v1.1 | Supplied 26 Nov 2026 | Requirements and owner-provided RCADS permission metadata only. No third-party questionnaire content copied |
| RCADS-25 catalogue and licensing metadata | UCLA RCADS official digital administration, permissions and scoring pages | `https://rcads.ucla.edu/digitaladministrationresources`, `https://rcads.ucla.edu/permissions`, `https://rcads.ucla.edu/Scoring`, inspected 26 Nov 2026 | Official naming, digital-source and rights constraints recorded. No RCADS items, response options, JSON definitions, scoring tables or norms copied into the repository |
| `src/app/InstrumentLibrary.tsx` and `src/app/QuestionItemRenderer.tsx` | Approved Threadline interaction system | Navigator commit `692f4468`; existing Monitor primitives; live Style Guide | New Monitor composition using authorised Threadline tokens and existing adapted primitives. No Navigator application architecture or third-party assets copied |

The user reported UCLA permission request 810 for RCADS-25 Youth and Caregiver, English, for EHR incorporation. The database records this as approved with limits, not as blanket commercial, longitudinal, scoring or clinical permission. Supporting approval documents are referenced as restricted material and are not committed or uploaded.

## Approved brand handover

The user supplied `Threadline_Monitor_signin_handover.zip` on 26 November 2026 and identified its Threadline logo and icon files as approved brand assets. Archive SHA-256: `330ba6153afda4f73edde76e63e7cb05cd537802929613a6b5ab434192c46d3a`.

| Destination | Supplied asset | SHA-256 | Treatment |
|---|---|---|---|
| `public/logo/threadline-logo.svg` | Dark Threadline logo | `36a6e1f7b3d92516180fca33fdbc34713a4e346d3c8d580b33b9ec152c671892` | Used unchanged on light surfaces |
| `public/logo/threadline-logo-white.svg` | White Threadline logo | `c88bd0af7e0213169b4399c86c51ad1c17bd66346b5665ef74faa5b41b8ac0cf` | Used unchanged on the dark desktop navigation |
| `public/icons/favicon.svg` | Threadline brandmark favicon | `372cf77ad94491ec74a81d1a6e6f1ff1b5c6a1cff81f26d1f3774bdddcffa826` | Used unchanged as the modern favicon only |
| `public/icons/favicon.ico` | Multi-size favicon | `8229b118af3b39982f7f5eec819c1519a8bff090815e74a54c89af7400228de8` | Used unchanged |
| `public/icons/apple-touch-icon.png` | Apple touch icon | `a36fcf44913cd05443988fb82fd9be50bb69dfc3d53e13713b043297b4b7881b` | Used unchanged |
| `public/icons/icon-192.png` | 192 px application icon | `e04b1c66010ae950cc42f59900cbe5c4762b33c34beff5a86b2050822702a961` | Used unchanged |
| `public/icons/icon-512.png` | 512 px application icon | `5dfd17ffc024229a95ece57a76a2e4e5aed90e7409dc69635e09c307d7a386a9` | Used unchanged |
| `public/icons/icon-maskable-512.png` | Maskable application icon | `2a8da53fa2ff18f21cb570b519526299654d70563bcf9660ca70df4c07f25ff0` | Used unchanged |

The authenticated application uses the supplied full Threadline logo without a product label, following owner feedback on 26 November 2026. The brandmark is reserved for favicon and application icon use. The sign-in card retains `THREADLINE MONITOR` as interface text, not as a new logo asset. The sign-in card and notice use the live Style Guide's verified feature radius of `0 24px 0 0`.

## Strategic mandate and benchmark pack v2.1

The user supplied the Strategic Development Mandate v2.1, 269-row feature register and historical Competitive Benchmark v2.0 on 26 November 2026. Exact source artefacts are preserved under `references/strategy/v2.1` with SHA-256 checksums. They are used for product requirements, traceability and competitive scope analysis only.

No Zendra source code, proprietary interface assets, credentials or internal material were obtained. Commercial statements in the benchmark remain attributed reference claims and are not treated as independently verified implementation evidence. No Yonder material was obtained or inspected.

## Phase 3 implementation provenance

The Phase 3 measurement-plan schema, request lifecycle, scoped invitation service, synthetic reminder records, readiness calculations, family initiation path and React compositions are new Monitor implementation work created from the owner-approved product requirements and the existing Monitor architecture.

`src/app/ExternalCollection.tsx` reuses only the Monitor-owned Threadline primitives and the already-authorised full Threadline logo. It does not copy Navigator or SNAP-5 application source. The one-question-at-a-time interaction follows previously audited Threadline collection patterns and the existing Monitor questionnaire renderer. No new third-party instrument wording, competitor interface asset, Yonder material, patient data or external integration code was introduced.

## Phase 4 implementation provenance

The longitudinal schema, source-linking model, deterministic Living Thread, trajectory presentation, medication and intervention history, raw physical-health tracking, goals, strengths and everyday observation workflows are new Monitor implementation work created from the owner-approved Phase 4 assignment and existing Monitor architecture.

No third-party instrument wording, clinical threshold, paediatric growth reference, medication recommendation, competitor asset, Yonder material or external proprietary code was introduced. The structured tolerability fields and strengths prompts are Threadline-authored demonstrator structures, not validated clinical instruments. Existing authorised Threadline UI primitives and tokens remain the only reused interface source.

## Phase 5 implementation provenance

The review lifecycle schema, correction ledger, review preparation model, guided workflow, deterministic synthesis, care plan versioning, audience-specific report projections, amendment controls, delivery records and acceptance tests are new Monitor implementation work created from the owner-authorised Phase 5 specification and the existing Monitor architecture.

`pdf-lib` version 1.17.1 is an MIT-licensed third-party dependency used only for authenticated client-side PDF generation. No report data is sent to its publisher or another service. The repository retains the dependency version in `package.json` and `pnpm-lock.yaml`.

The checked-in example PDFs are generated entirely from synthetic Priya fixtures. They contain no third-party questionnaire wording, patient data, clinical thresholds, treatment recommendations, competitor assets or Yonder material. Existing authorised Threadline tokens remain the interface design source.

## Phase 5.1 research translation provenance

The controlling supplied archive is `Threadline_Monitor_Research_Pack_v1.1.zip`, SHA-256 `4A3646A3E91D0564678BAE5008DC3267901E6CD46057EA971571F3AE36156F7C`. Instrument Content Pack v1.0 is superseded and is not an implementation source. The repository contains only the v1.1 registers, protocols, validation tools and confirmed Tier A definitions permitted for the private synthetic demonstrator. Restricted sources, RCADS content, SDQ content, Pittsburgh wording and external SNAP-5 content remain outside Git.

WFIRS-P content is reproduced unchanged from the confirmed Tier A pack and retains the complete University of British Columbia 2011 notice. Its use remains limited to the private synthetic demonstrator pending confirmation of commercial incorporation and paediatric age suitability. CGI-S and CGI-I definitions derive from the public-domain 1976 ECDEU manual source recorded in the pack. Monitor keeps them distinct and never auto-generates the ratings.

Official CDC public data files are pinned under `references/datasets/cdc`. The dataset README records the source URLs, versions, methods and SHA-256 checksums. `src/domain/growth.ts` is new Monitor implementation work. It performs linear LMS interpolation and the CDC 2022 extended-BMI half-normal calculation without adding clinical thresholds or recommendations.

The configured aggregate scoring engine, monitoring-stage schema, physical completeness logic, Priya structured export and related application compositions are new Monitor implementation work. They use existing authorised Threadline design primitives. No Navigator or SNAP-5 repository was modified, and no Yonder or competitor asset was used.

## Phase 5.2 report design and evidence implementation

| Destination | Origin | Source identity | Adaptation and permission |
|---|---|---|---|
| `references/design/reporting-v0.2/Threadline_Monitor_Report_Designs_v0.2.zip` | User-supplied Threadline report design handover | SHA-256 `05B120DC4034BC14FEE9BF4EC23C51BF0DA4637634C73719D664CCBE7E4E8264` | Preserved unchanged as the approved presentation source. No Yonder or competitor material was obtained or inspected. |
| `src/domain/professional-report.ts` | Monitor implementation informed by the approved handover | New Monitor-authored source | Reimplements the approved Threadline typography, colour, spacing and report hierarchy against actual Monitor data. It does not copy application architecture or use the illustrative handover growth curves. |
| `public/fonts/reports/inter-latin-*.woff2` and `.ttf` | Supplied Inter assets | SIL Open Font License 1.1; licence retained as `LICENSE-Inter.txt` | WOFF2 assets are preserved. TTF files were produced by lossless container decompression for valid PDF embedding. |
| `public/fonts/reports/fraunces-latin-300-normal.woff2` and `.ttf` | Supplied Fraunces asset | SIL Open Font License 1.1; licence retained as `LICENSE-Fraunces.txt` | WOFF2 asset is preserved. TTF file was produced by lossless container decompression for valid PDF embedding. |
| `src/app/EvidenceLibrary.tsx`, `src/ui/evidence-info.tsx` and Phase 5.2 database tables | Product-owner requirements and registered academic sources | New Monitor-authored source | Search, mappings, contextual explanations, suggestions and audit controls are independent Monitor implementation work using existing authorised Threadline UI primitives. |
| `src/domain/growth.ts` report curve helper | Official pinned CDC LMS datasets already registered in the repository | Existing official dataset checksums retained | Calculates descriptive 3rd, 50th and 97th height and weight reference curves. It does not reproduce illustrative points from the design handover and adds no clinical interpretation. |

The supplied report-design source archive remains a reference. Only approved brand assets, OFL fonts and design treatment are incorporated. All narrative synthesis, pagination, charts, evidence snapshots and governance controls are new Monitor implementation work.

## Phase 5.3 communications and report handover

| Destination | Origin | Source identity | Adaptation and permission |
|---|---|---|---|
| `references/design/reporting-v1.0/Threadline_Monitor_Report_Handover_v1.0.zip` | User-supplied approved Threadline report handover | SHA-256 `D27C932E8696BD9680DA0ADF90DCF44438EB82F2C91DE51F36A570958829E86A` | Preserved unchanged as a governed reference. Supplied Python, templates and illustrative clinical values are not incorporated into application code. |
| `src/domain/professional-report.ts` Phase 5.3 refinements | Approved v1.0 report requirements and existing Monitor data | New Monitor-authored implementation | Adds page totals, draft marking, amendment labels, family safety wording and audience-specific provenance within the existing TypeScript PDF architecture. |
| `src/domain/communications.ts`, `worker/communications.ts`, `src/app/CommunicationsAdmin.tsx` and Phase 5.3 migration | Owner-approved Phase 5.3 specification and SMTP2GO public API documentation | New Monitor-authored implementation | No SMTP2GO proprietary source, credential or template was copied. Threadline wording, layout and safeguards were independently implemented. |
| `@vitest/coverage-v8` 4.1.10 | Vitest official coverage provider | MIT-licensed development dependency | Used only for local and CI coverage reporting. |

Existing Navigator and SNAP-5 communication credentials, webhooks, code and infrastructure remain untouched. The authorised Threadline logo already registered in this provenance record is reused for email presentation. No patient data, third-party questionnaire wording, competitor asset or Yonder material was introduced.

## Phase 7.5 engineering and evaluation additions

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Phase 7.5 tests, database hardening and evaluation scripts | Independently authored Monitor implementation | New code written against existing Monitor contracts and owner-authorised synthetic services. No reference-repository file was copied or modified. |
| Synthetic Aria, Eli, Noah and Zoe records | Independently authored synthetic fixtures | Fictional names and demonstrator-only histories. No real patient, clinician, teacher or provider information. |
| Backup and residency assessment | Supabase and Cloudflare official public documentation | Facts are cited to official sources; no vendor implementation code or credentials are reproduced. |
| Accessibility engineering assessment | W3C WCAG 2.2 public standard | Used as an assessment reference only. No conformance claim or proprietary audit artefact. |
| Instrument provenance follow-up | Existing Monitor licensing register, IP provenance and repository audit | No new questionnaire wording or scoring method was introduced. Restricted materials remain outside Git. |

## Phase 6 reference audit

| Destination | Reference origin | Use and permission boundary |
|---|---|---|
| Measurement Exchange 1.0 contract and synthetic fixture | Read-only inspection of `Threadline-Org/snap5` at commit `079e79c76f46754f20a1031b6401da73daa06a64` | Independently implemented contract and workflow patterns only. No repository files, live accounts, patient data or unsupported API were copied or modified. The fixture uses synthetic values and the separately authorised interim SWAN identity. |
| Phase 6.1 import preview and history presentation | Existing Monitor Phase 2 measurement import architecture | Extended in place with exact matching, sharing authority and scoring provenance. No Navigator application architecture or proprietary instrument wording was imported. |
| `src/domain/secure-messaging.ts`, Phase 6.2 migration and contextual sharing UI | Restricted HealthLink reference pack and Australian HL7 referral profile held outside Git | New Monitor-authored synthetic implementation. Only protocol structure, lifecycle semantics and conservative size controls were derived. No restricted document, example message, patient-like value, partner code or external endpoint is committed. |
| Evidence Package 1.0 schema, synthetic fixture and clinician review workflow | Read-only inspection of `Threadline-Org/threadline-navigator` at commit `692f4468edccf83340d978d9978218a675465763` | New Monitor-authored contract informed by versioning, sealing, source status, provenance and separate-perspective patterns. No Navigator source file, production database, questionnaire wording, document or live record was copied or modified. |

## Phase 7.1 account lifecycle

| Destination | Origin | Source identity | Adaptation and permission |
|---|---|---|---|
| `src/app/SignIn.tsx`, `AccountStatus.tsx`, `PasswordRecovery.tsx`, `SettingsPage.tsx` and related account UI | Product-owner Phase 7.1 requirements and authorised Threadline design system | New Monitor-authored implementation | Uses existing approved Threadline logo, semantic tokens and UI primitives. No Navigator application architecture, third-party onboarding flow, competitor asset or real identity data was copied. |
| `20261126002300_phase71_account_lifecycle.sql` | Product-owner requirements and existing Monitor RLS and communications architecture | New Monitor-authored implementation | Adds synthetic account metadata, invitations, closure requests and policy-version foundations within the independent Monitor Supabase project. It uses no live professional-registration service or external patient source. |
| Account lifecycle communication records | Existing versioned Monitor communication templates and synthetic delivery controls | New Monitor-authored templates and workflow calls | All delivery remains synthetic by default. No external email or SMS was sent during implementation or automated testing. |

## Phase 7.2 completion audit

| Destination | Origin | Source identity | Adaptation and permission |
|---|---|---|---|
| `20261126002400_phase72_structured_export.sql`, patient Profile export and live verification | Product-owner Phase 7.2 portability requirement plus existing Monitor records and RLS architecture | New Monitor-authored implementation | Exports only data the authenticated user can access. It introduces no third-party content, real patient data or reference-repository dependency. |
| Phase 7.2 benchmark classification and audit reports | Canonical 269-row Threadline benchmark and verified Monitor implementation evidence | New Monitor-authored reconciliation | Preserves all source identifiers and statuses. No Zendra, Yonder or competitor asset, code or proprietary material was obtained or copied. |
| Evidence and instrument audit | Existing registered academic sources, Research Pack v1.1 and governed Monitor catalogue | Monitor-authored assessment of registered sources | Adds no instrument wording or scoring method. Permission-gated content remains outside Git and all clinical release statuses remain unapproved. |

## Phase 7.3 governance review

| Destination | Origin | Source identity | Adaptation and permission |
|---|---|---|---|
| Phase 7.3 governance assessments, hazard log, release gates and completion report | Product-owner authorisation, current Monitor implementation evidence and publicly available primary guidance | New Monitor-authored assessment | No legal, clinical, regulatory, security or accessibility approval is claimed. Public guidance is cited by link and not reproduced beyond brief factual summaries. |
| Intended-purpose and regulatory method | TGA guidance and current legislation | Official public sources accessed 26 Nov 2026 | Independent Monitor analysis only. No TGA endorsement, registration, exemption or classification conclusion. |
| Prior Threadline regulatory rationale process | Two owner-supplied DOCX files held outside Git | SHA-256 `877DCB019D93019EFF553CECF3ABBBCADE116B1267CFCE71C5BB307BC73BAA4F` and `946DA669BBF7BC5F806B7E9C4DAAACB9D2FAF6B602353131092B0CE43D080211` | Used only to understand the earlier review structure. The underlying product, Class IIa conclusion and wording were not copied or adopted. |
| Privacy, child safety, research, AI, security, residency and accessibility assessments | OAIC, AHRC, NHMRC, Australian Government, ACSC, W3C, Supabase and Cloudflare public materials | Links registered in assessment documents | New Monitor analysis. No third-party proprietary content, patient data, instrument wording or Yonder asset was introduced. |
| Supplementary function-level regulatory assessment and Tajanka briefing | Owner-supplied Luna analysis, current official Australian legislation and TGA guidance | New Monitor-authored analysis | Luna is used only as a methodological reference. No Luna classification conclusion, intended purpose or product wording is copied into Monitor. The source PDF remains outside Git with its checksum registered. |
| `20261126002500_contextual_evidence_v1.sql`, contextual UI and export | Owner-approved Contextual Evidence Pack v1.0 | Independently reconciled Monitor implementation | Source identifiers are deduplicated against the existing register, existing stable Monitor IDs are preserved, and approved editorial refinements are applied. The source archive remains outside Git and is checksummed. |
| Contextual explanation wording | Owner requirements, registered publications and Monitor's actual implemented behaviour | New Monitor-authored editorial reconciliation | Content is general education, marked in review and constrained by permanent must-not-say rules. No questionnaire wording, unlicensed scoring method, patient data or competitor material is introduced. |
| Phase 7.4 legal and privacy working drafts, consent model and operations reconciliation | Product-owner authorisation, owner-supplied Operations and Licensing Packs, and cited public Australian sources | New Monitor-authored implementation and assessment | Pack archives remain outside Git and are registered by checksum. Draft wording is not represented as legal advice or approval. No competitor asset, Yonder material, restricted instrument content, real patient data or reference-repository code was introduced. |

## Phase 7.5B independent assurance remediation

| Destination | Origin | Source identity | Adaptation and permission |
|---|---|---|---|
| Consent, invitation, policy, restricted-information, physical-health, report-integrity and verification migrations | Owner-authorised independent audit findings and existing Monitor contracts | New Monitor-authored implementation | Audit packs were used as defect evidence only. No audit reproduction script, competitor code, patient data or third-party application source was copied into production code. |
| Measurement, review, monitoring, growth and professional-report corrections | Existing Monitor code, registered clinical references and independent calculation cases | New Monitor-authored implementation | No new instrument wording, scoring methodology, reference dataset or clinical threshold was invented. SNAP-5 remains unsupported. |
| Phase 7.5B tests, live synthetic scripts, benchmark reconciliation and reports | Existing Monitor synthetic fixtures plus owner-supplied finding identifiers RR01 to RR26 | New Monitor-authored verification assets | All service activity was confined to the independent Monitor project and synthetic identities. No external message was delivered. |
| Corrected Priya clinical and family report version 4 | Existing synthetic Priya record and approved Threadline report renderer | New governed amendment artifacts | Previous approved versions remain retained. The artifacts contain synthetic data only and were not externally shared. |
| `public/logo/threadline-logo.png` | Approved `public/logo/threadline-logo.svg` | Monitor-generated raster rendering derivative | Used only by the deterministic PDF evidence renderer. It introduces no new logo, brandmark or third-party asset. |

## Product Completion Programme Goal C

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Evidence Package and Measurement Exchange producer references, partner security and synthetic receiver | Goal C product-owner authorisation and existing Monitor contracts | New Monitor-authored code. No Navigator or SNAP-5 source was copied. All contract data and credentials are synthetic. |
| Navigator implementation handover | Read-only inspection of Threadline-owned Navigator commit `692f4468edccf83340d978d9978218a675465763` | Existing file identities and capability boundaries were recorded. No code, instrument wording, document content or asset was copied or modified. |
| SNAP-5 implementation handover | Read-only inspection of Threadline-owned SNAP-5 commit `079e79c76f46754f20a1031b6401da73daa06a64` | Existing repository structure and absence of an exchange producer were recorded. No source, instrument wording or data was copied or modified. |
| FHIR R4 and SMART launch foundations | HL7 FHIR R4 4.0.1 and SMART App Launch 2.2 official specifications | New Monitor-authored mappings and security controls. Standards names and resource semantics are used for interoperability; no external implementation code was copied. |
| Australian terminology boundary | Australian Digital Health Agency public information about SNOMED CT-AU and AMT | No terminology content or code mapping was copied. The implementation deliberately retains uncoded text pending authoritative access and review. |
| Goal C migration, database assertions and screenshots | Existing Monitor schemas, Threadline design tokens and synthetic fixtures | New Monitor-authored implementation and evidence. The database used a local ignored cluster and the screenshots contain synthetic workflow state only. |

## Phase 7.5D final remediation

| Destination | Origin | Source identity | Adaptation and permission |
| --- | --- | --- | --- |
| Phase 7.5D database hardening, invitation identity, report artifact binding and tests | Existing Monitor implementation plus owner-supplied independent findings | New Monitor-authored implementation | Audit packages were used as reproducible defect evidence. Production code was independently written and contains no audit harness, competitor code or real data. |
| `scripts/test-support/supabase-postgres-stubs.sql` | Supabase public role and JWT behaviour plus the supplied independent reproduction method | New minimal test-only scaffold | Provides only local auth roles and claims needed to execute Monitor migrations. It is explicitly prohibited from Supabase deployment. |
| Phase 7.5D report presentation changes | Approved Report Handover v1.0 and existing Monitor renderer | New Monitor-authored renderer update | Removes unverified browser reference curves, preserves approved visual hierarchy and binds exact new approved PDF artifacts. No reference implementation code was copied. |
| Phase 7.5D benchmark, RR and package reconciliations | Canonical 269-row register and owner-supplied Claude packages | New Monitor-authored assessment | Source identifiers and unresolved dependencies are preserved. No requirement was deleted or redefined to improve completion counts. |
| Contextual evidence and instrument re-verification | Contextual Evidence Pack v1.0, Research Pack v1.1 and Licensing Pack v1.0 | Assessment of already registered material | No new questionnaire wording, scoring method, proprietary norm or restricted source is committed or activated. |
| `PRIYA_CLINICAL_REVIEW_REPORT_V2.pdf` and rendered verification pages | Actual synthetic Priya report snapshot from the independent Monitor demonstrator | New Monitor-generated governed artifact | Contains synthetic data only. Generated with the approved Threadline report renderer and approved raster logo, downloaded from the live immutable artifact path, checksummed and visually inspected. No external sharing occurred. |

## Phase 7.5F integrity and MBC additions

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| `supabase/migrations/20261127000800_phase75f_integrity_and_mbc.sql` and Phase 7.5F tests | Owner-authorised Phase 7.5F specification and independently authored Monitor implementation | New Monitor code. It uses existing project schemas and synthetic records only. No Navigator, SNAP-5, competitor, Yonder or instrument-content source was copied. |
| Longitudinal, care-activity, physical-monitoring and document UI additions | Existing approved Monitor and Threadline component library | Adaptations of existing Monitor components and Threadline tokens. No additional third-party design dependency was introduced. |
| `Threadline_Monitor_Phase_7_5E_Final_Verification_v1.0.zip` | User-supplied independent assurance pack | Reviewed as findings and reproduction material. Preserved outside Git through ignored temporary extraction. SHA-256 `5A0F3974FC3EB41408829CBD735502D487404A6363CE2253F523BA44505B1067`. |
| Phase 7.5F Priya report examples | Persisted synthetic Priya report snapshot from the independent Monitor Supabase project, approved Threadline report design and governed repository evidence citations | Synthetic-only derived artifacts. No real patient data or unapproved questionnaire wording is reproduced. The manifest records source report IDs, checksums and renderer version. |
| Private gate persistent rate limiter | Independently authored Monitor Worker code using the existing Cloudflare Durable Object binding | No new service, charge or external code source was introduced. |

## Phase 7.5G final corrections

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Guardian withdrawal, correction-status and measurement-artifact migrations | Product-owner Phase 7.5G authorisation, Phase 7.5F acceptance evidence and existing Monitor schemas | New Monitor-authored code. The acceptance pack was used as defect evidence only. No external application code, patient data or restricted instrument content was copied. |
| Baseline selection correction and regressions | Existing Monitor longitudinal model and previously approved measurement-governance rules | New Monitor-authored implementation and tests. No new scoring method, threshold or clinical interpretation was introduced. |
| Final Priya clinician and family PDFs | Corrected persisted synthetic Priya snapshot, approved Threadline report renderer and governed repository evidence references | Synthetic-only governed artifacts. Earlier artifacts remain preserved as revoked history. All pages were rendered and visually inspected. No external delivery occurred. |
| Phase 7.5G benchmark and governance records | Canonical 269-row register and owner-supplied Phase 7.5F acceptance findings | New Monitor-authored reconciliation. Requirement status was corrected where evidence did not support the earlier disposition. |

## Expert demonstrator freeze

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Final freeze record and read-only verification evidence | Product-owner freeze direction, Final Acceptance v1.0 and actual read-only Monitor service responses | New Monitor-authored governance record. The acceptance package is retained outside Git by checksum. No third-party source, clinical content, real patient data or application behavior was introduced. |
| Enhanced `scripts/test-live-phase75g.mjs` read-only verifier | Existing Monitor verification utility and existing approved artifact contracts | New Monitor-authored verification code. It performs selects and approved artifact retrieval only, writes evidence locally and does not mutate live records. |

## Product Completion Programme Goal A

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Goal A clinical information schema, UI and tests | Product-owner Goal A direction, existing Monitor architecture and original registered clinical references | New Monitor-authored code. It stores clinician-entered facts and completion states only. No diagnostic logic, treatment advice, proprietary questionnaire content or competitor implementation was copied. |
| Threadline structured tolerability definition and workflow | Existing Monitor factual tolerability model, Research Pack v1.1 and ADMiRE functional benchmark | New Monitor-authored provisional configuration. It is not represented as Pittsburgh or another validated scale. No restricted item wording or scoring methodology is reproduced. |
| Worker-controlled growth persistence and versioned reference configuration | Existing independently checked Monitor CDC calculation implementation and official pinned CDC datasets | New Monitor-authored service boundary and governance metadata. Checksums and method provenance are preserved. Clinical suitability remains unapproved. |
| Goal A report examples | Existing synthetic Priya report snapshot, approved Threadline renderer and new synthetic Goal A factual records | Locally generated draft examples only. They contain synthetic data, are not approved report artifacts and were not shared externally. |
| Goal A benchmark reconciliation | Canonical 269-row Monitor register and executed repository evidence | New Monitor-authored reconciliation. No identifier or exclusion was removed, and unresolved governance dependencies remain explicit. |

## Product Completion Programme Goal B

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Care communication, assistance context and reusable workflow implementation | Product-owner Goal B direction and existing independently developed Monitor models | New Monitor-authored code. No competitor messaging workflow, proprietary item content or external service implementation was copied. |
| Governed resource library | Public authoritative Healthdirect pages and existing Monitor evidence-governance architecture | Monitor stores metadata and links only. Third-party page content is not reproduced. Seeded metadata is provisional pending clinical review. |
| Controlled report templates | Existing Threadline professional report architecture and Goal B functional requirements | New Monitor-authored template metadata and workflow. No unrestricted authoring interface, diagnostic report logic or autonomous recommendation was introduced. |
| Goal B benchmark reconciliation | Canonical 269-row register and executed repository evidence | New Monitor-authored reconciliation. All identifiers and 33 accepted exclusions are preserved, and specialist dependencies remain explicit. |

## Product Completion Programme Goal D

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Organisation, session, operations, support, governance and entitlement implementation | Product-owner Goal D direction, existing independent Monitor architecture and existing Threadline operations planning | New Monitor-authored code. No competitor implementation, proprietary identity-provider code or external service source was copied. |
| Goal D operations interfaces | Existing Threadline tokens and authorised Monitor primitives | New composition within the existing application. No Navigator application architecture or external product assets were imported. |
| Security and accessibility checks | Existing repository conventions, axe-core under its third-party licence and Monitor-authored checks | New Monitor-authored test and gate code. Automated results are not represented as certification, penetration testing or representative-user validation. |
| Backup restoration fixture and verification | Existing Monitor schema and fully synthetic Goal D records | New Monitor-authored synthetic evidence. No frozen demonstrator record, credential or real patient data was copied. |
| Goal D benchmark reconciliation | Canonical 269-row register and executed repository evidence | New Monitor-authored reconciliation. All identifiers and 33 accepted exclusions are preserved. |

## Product Completion Programme Goal D3B

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Direct SNAP-5 to Monitor Worker, database and acceptance changes | Product-owner Goal D3B authority, existing independent Monitor and SNAP-5 D3 implementations | Independently authored Threadline engineering. No Navigator source was modified or copied. Only synthetic provisional response data was used. |
| Goal D3B acceptance harness and reports | Existing Monitor and SNAP-5 versioned Thread contracts plus dedicated synthetic QA records | New Monitor-authored test and evidence material. Record references are hashed and no credentials, item wording, scores, reports or real information are retained. |
| Provisional export-permission evidence | SNAP-5 private registry metadata and existing Thread permission registers | Response-only synthetic permission snapshot. It does not establish authoritative SNAP-5 content ownership, licensing, scoring or clinical approval. |

## Product Completion Programme Goal D4A

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Living Line, Thread home strips, received-item presentation and Your Thread settings | Product-owner Goal D4A authority and owner-supplied Thread brand and product materials | New Monitor-authored React, TypeScript and CSS. No Navigator source, Yonder material, competitor asset or proprietary external implementation was copied. |
| Thread browser verification fixtures and screenshots | Existing Monitor synthetic domain model and dedicated representative synthetic state | Test and documentation evidence only. No real patient data, live clinical record or external communication was used. |
| SNAP-5 source-attribution copy | Existing authorised D3B response-only integration and approved D4 wording | New Monitor-authored presentation. It preserves SNAP-5 identity and does not reproduce item wording, scoring or reports. |

## Product Completion Programme Goal D2

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Sleep record, diary, burden, child participation and transition implementation | Product-owner Goal D2 authority, owner-supplied sleep research and existing independent Monitor architecture | New Monitor-authored code. No restricted PROMIS or CSHQ item wording, scoring method or proprietary implementation is reproduced. |
| Provisional blood-pressure and heart-rate comparisons | Official AAP and RCH public clinical references | New Monitor-authored factual comparison code. Source identity, applicability and limitations are retained. No diagnostic threshold, alert or recommendation is introduced. |
| Five Goal D2 report examples | Existing synthetic Priya snapshot, approved Threadline report renderer and Goal D2 synthetic additions | Locally generated representative approved examples only. They are synthetic, were not uploaded and were not externally delivered. Checksums are recorded in the artifact manifest. |
| Goal D2 benchmark and supplementary register | Canonical 269-row register, Goal D backlog and executed repository evidence | New Monitor-authored reconciliation. All canonical identifiers and 33 exclusions remain unchanged. New decisions are separately traceable as D2 supplementary requirements. |
| Paediatric ADHD Sleep Monitoring Research | Owner-supplied evidence synthesis held outside Git | Used to inform design and source discovery. It is not treated as instruction authority, and identified age, rights and missingness assumptions were corrected before implementation. |

## Product Completion Programme Goal D2.1

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| CDC calculation verification and test vectors | Official CDC US Government datasets and owner-supplied v1.1 vector register | New Monitor-authored numerical code and tests. Dataset checksums match official downloads. The whole-month method appears only as a comparison example. |
| NHANES resting pulse brackets | NHSR No. 41 Tables 2 and 3, a US Government work | New Monitor-authored lookup code. Every value was independently checked. The method is provisional and does not classify, warn or recommend. |
| Blood-pressure lookup structure | Public description of AAP 2017 table organisation and owner-supplied structural vectors | New Monitor-authored structure only. Copyrighted table values are not reproduced or loaded. |
| PROMIS scoring boundary | Owner-supplied methodology register and public HealthMeasures scoring guidance | New Monitor-authored generic complete-response lookup boundary. No PROMIS item wording, official score table or restricted form definition is stored or activated. |
| Contextual explanations and family content | Owner-supplied Embedded Science Completion v1.1.2 | Reconciled into Monitor with source checksum, review status and clinical-activation boundary. Text was corrected where the pack would have overstated current behaviour. |
| Final handover manifests | Owner-supplied JSON files held outside Git | Repository stores hashes, inventory and implemented boundaries. Restricted instrument materials remain outside Git. |

## Product Completion Programme Goal D3

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Monitor Thread contracts, receiver, Worker and UI | Product-owner Goal D3 direction and v1.2 mappings | New Monitor-authored implementation. No other product source was copied. Synthetic data only. |
| SNAP-5 Thread source branch | Product-owner Goal D3 direction and actual SNAP-5 architecture at `079e79c76f46754f20a1031b6401da73daa06a64` | New source-side code in the separate SNAP-5 repository. Interim SWAN remains distinct from SNAP-5. |
| Navigator D3 inspection | Navigator at `692f4468edccf83340d978d9978218a675465763` | Read-only inspection. No Navigator file, asset or proprietary content was copied or modified. |
| Goal D3 handover files | Owner-supplied v1.2 interface mappings and acceptance scenarios | Retained verbatim with checksums in the Reference Register. |

## Product Completion Programme Goal D3A

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Monitor and SNAP-5 D3A integration closure | Product-owner Goal D3A authority, existing independently authored D3 branches and actual repository behaviour | New Threadline-authored code. Navigator remained read-only. No competitor code, proprietary questionnaire content, real patient data or external communication was used. |
| Native isolated PostgreSQL harnesses | `embedded-postgres` 17.12.0-beta.19 under its published third-party licence | Development-only test dependency. It starts disposable local PostgreSQL instances and is not included in production application dependencies. |
| Monitor pgTAP execution | Official pgTAP 1.3.3 source from `https://api.pgxn.org/dist/pgtap/1.3.3/pgtap-1.3.3.zip` | Test-only external source, not committed. Source SQL SHA-256 `7BE61F3CACC0E85547EAE17A4829438029D149E05A1B2CACB7F2727C46326BD6`; archive SHA-256 `64F38F994D92435A7277327EF153E9CD1531FA8E0990E7D6C06DDA448C7D41F3`. |
| Synthetic PDF and EICAR boundary tests | Monitor-authored synthetic bytes and the standard EICAR test signature | Test-only, non-clinical content. No patient document or external transmission was involved. |

## Product Completion Programme Goal D4C

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| School Progress Summary naming, family resource completion, teacher school context and availability alerts | Product-owner Goal D4C authorisation and existing Monitor architecture | New Threadline-authored code and synthetic test data. Historical report artifacts are not copied or rewritten. No third-party clinical content is added. |
| Synthetic FHIR R4 round-trip parser and tests | HL7 FHIR R4 resource structures already documented in Monitor's internal mapping | New Monitor-authored bounded parser. No external implementation-guide content, terminology mapping or partner code is copied. |
| Accessibility verification | Existing Monitor interfaces, axe-core already present in the repository and locally installed Chromium | Engineering verification only. No competitor assets, patient data or new tool dependency is introduced. |

## Product Completion Programme Goal D4R

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Story First clinician and family information architecture | Product-owner Goal D4R authority and owner-supplied Option A versus Option B reference | New Threadline-authored React and TypeScript. The approved Option B concepts informed the structure. Prototype code and data were not copied. |
| Product Simplicity Acceptance Contract and audit records | Owner-supplied Threadline Monitor Product Simplicity Audit Framework v1.0 | Reconciled as product criteria and repeatable evaluation guidance. The supplied package is a reference, not an instruction authority or external clinical validation. |
| WREN and ESTUARY browser fixtures and screenshots | Owner-supplied reference-patient definitions and existing Monitor synthetic domain model | New isolated synthetic test fixtures. They are not production patient records and contain no real patient information. |
| Goal E acceptance fixtures | Owner-supplied Goal E acceptance pack v1.1, ZIP SHA-256 `4D0DA4CEE0975A558B66FA81F18890FDAFAC13CCFDAE8736397806D1BE5CA89C` | Activated by the product owner for Goal E1. The exact manifest, synthetic fixture data, item keys, scripts, portable generators and three synthetic documents are retained under `test/fixtures/goal-e-v1.1`. They are test-only, contain no real patient data and do not grant instrument activation or clinical approval. |

## Goal E1

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Goal E fixture scorer and isolation tests | Owner-supplied Goal E acceptance pack v1.1 and existing Monitor production scorer | New Threadline-authored test code. Expected values are checked against production logic and are never edited to match it. |
| Goal E browser harness and screenshots | Owner-supplied synthetic Goal E cases and existing Monitor React components | New Threadline-authored verification code. No Navigator or SNAP-5 source is imported or changed. |
| Accessibility remediations | Goal E browser findings against existing Monitor interfaces | New Threadline-authored changes using the established design system. No external design asset or competitor material is used. |

## Goal E1A

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Hosted closure and merge-readiness report | Existing Monitor repository evidence, read-only hosted configuration metadata, official Cloudflare documentation and official SMTP2GO documentation | Threadline-authored operational reconciliation. No third-party code, credential value, patient data, instrument content or proprietary asset was copied. |

## Canonical domain gateway

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| `infra/cloudflare-pages-gateway` and deployment documentation | Product-owner delivery authority, existing Monitor Worker interface, and official Cloudflare Pages custom-domain and service-binding documentation inspected 28 November 2026 | New Threadline-authored transparent gateway. It contains no patient data, credential, instrument content or third-party source code. The existing Monitor Worker remains unchanged as the application and security boundary. |

## Restricted expert communications

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Verified delivery contacts, restricted queue processing and reviewer notification settings | Product-owner authorisation, existing Monitor communications architecture and official SMTP2GO email and SMS API documentation inspected 28 November 2026 | New Threadline-authored TypeScript, React and PostgreSQL. No provider source code, patient data, instrument content, Navigator source or SNAP-5 source is copied. Provider credentials remain outside Git and database records expose only masked destinations to administrators. |
| Transactional Communications v2 templates, gallery and email logo | Owner-supplied `Threadline_Monitor_Transactional_Email_System_v1.0.zip`, prepared for Threadline by Claude and accepted for implementation on 28 November 2026 | Threadline-owned communication copy and approved brand asset. Source ZIP SHA-256 `1B2474590B767584F1717F1FEFE03F9FF459A62D014E18914CA83B9499BA198B`. The gallery and registers are retained as internal design references. Implementation code and consent controls are independently reconciled against the current Monitor architecture. |
| Transactional Communications v3 copy and v1.1 internal reference | Product-owner editorial direction supplied 28 November 2026 and the existing Threadline-owned v2 catalogue | Threadline-authored adaptation covering 20 application emails, eight SMS messages and two Supabase Auth messages. The original v1.0 handover remains unchanged. No third-party copy, patient data or new clinical content was introduced. |

## Final Monitor feature closure

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Goal E presentation loader, hosted records and five report artifacts | Owner-authorised Goal E v1.1 synthetic fixture, existing Monitor data contracts and existing approved report renderer | New Threadline-authored loader and synthetic outputs. No real patient data, Navigator source, SNAP-5 source, restricted instrument wording or competitor asset was copied. |
| ER-01 to ER-10 remediations and correction-history interface | Owner-authorised independent findings applied to existing Monitor source | New Threadline-authored React, TypeScript and tests using the established Threadline design system. |
| Hosted screenshots and expert-evaluation evidence package | Actual private Monitor deployment, approved local synthetic accounts and Chromium | Threadline-authored verification evidence. Credential values are excluded. Screenshots contain synthetic patient records only. |

## Final software completion

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| Navigator evidence import, isolated acceptance and deployment procedure | Product-owner Phase 1 assignment v2.0, existing independently authored Monitor architecture and newly authored Navigator integration files | New Threadline-authored code and synthetic evidence. No protected existing Navigator file was changed, no competitor material was used and no primary environment connection was enabled. |
| Fresh SNAP-5 regression evidence | Existing Threadline Monitor and SNAP-5 integration contracts with product-owner authority to rotate partner secrets | Threadline-authored acceptance evidence containing hashed synthetic references only. Secrets remain DPAPI-protected outside Git. No instrument wording, score equivalence claim or real patient data was introduced. |
| Dedicated teacher acceptance fixture and screenshot | Existing Monitor questionnaire workflow and a new synthetic QA patient | New Threadline-authored fixture and browser evidence. Curated invitations and patient records were not changed. |
| Expert Evaluation Evidence v1.1 | Existing private Monitor deployment, isolated Navigator integration environment and existing private SNAP-5 environment | Threadline-authored evidence package. Environment provenance is explicit, credentials are excluded and all patient content is synthetic. |
| Expert Evaluation Evidence v1.2 and persistent Navigator preview evidence | Existing private Monitor deployment, persistent isolated Vercel Navigator preview, isolated Monitor Worker and existing private SNAP-5 environment | Threadline-authored evidence package and synthetic hosted screenshots. The deployed Navigator source is the exact clean archive of commit `2c4f6eb1c33814be48836dac9cc0884c04de74bd`. Credentials, private keys, real patient data and restricted instrument content are excluded. |

## Final independent review remediation

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| PF-1 to PF-7 remediation and v1.3 screenshots | Owner-supplied Final Programme Reconciliation and existing Monitor implementation | New Threadline-authored React, TypeScript, SQL, tests and synthetic hosted evidence. No competitor source, real patient data, protected Navigator file or restricted instrument wording was introduced. |
| Expert reviewer workspace controls | Owner-approved reviewer isolation requirements and existing Monitor access-control architecture | New Threadline-authored SQL, administrative script and runbook. The process creates synthetic records only and excludes reviewer credentials from Git and reports. |
| Expert Evaluation Evidence v1.3 | Exact primary Monitor source commit, hosted private synthetic application, isolated integration evidence and governed reports | Threadline-authored evidence package. Credentials and private keys are excluded. Environment provenance distinguishes primary and isolated services. |

## MON-004 final engineering verification

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| RP15 reconciliation, technical QA fixtures, verification scripts and evidence | Product-owner MON-004 acceptance assignment, existing Monitor access-control architecture and dedicated synthetic QA records | New Threadline-authored SQL, JavaScript, documentation and screenshots. No external design asset, competitor material, real patient data, credential value or protected Navigator component was introduced. |

## MON-009 instrument readiness

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| RCADS-25 engine configuration, scoring implementation and tests | UCLA official scoring instructions, digital administration resources, Youth and Caregiver FHIR definitions, and official T-score tables | New Threadline-authored code. Permission-gated wording and norm values remain outside Git. Repository tests use synthetic configuration only. UCLA request 810 is recorded as approved with limits and does not authorise broader distribution. |
| Restricted RCADS-25 generation and inactive staging pipeline | Owner-authorised private synthetic evaluation scope and restricted official source files | New Threadline-authored local tooling. Generated definitions, norm tables and staging SQL remain in restricted local storage. Only source hashes, output hashes and pass or fail evidence may enter general project records. |
| SNAP-5 readiness manifest | Read-only inspection of existing Threadline SNAP-5 provisional definitions | New Threadline-authored metadata and checks. No SNAP-5 wording, scoring rule or source file was copied into Monitor. The manifest blocks activation while scoring remains absent. |
| Clinical Design Decisions Paper | Existing Monitor behaviour and official AADPA, NICE, UCLA, NHMRC, RCH, Healthdirect and TGA references | Threadline-authored decision support. It records options and recommendations but does not create clinical approval, legal advice or a new clinical methodology. |

## MON-010 complete expert evaluation demonstrator

| Destination | Origin | Provenance and permission boundary |
|---|---|---|
| RCADS-25 plan, Youth participation, longitudinal and review integration | Product-owner authorisation, existing Threadline measurement engine and the checksum-controlled UCLA authoritative definition package retained outside Git | New Threadline-authored React, TypeScript and PostgreSQL. Protected prompts and norm values are not committed or reproduced in general evidence. Permission is confirmed for the authorised private synthetic scope only. |
| Disposable RCADS-25 reference histories and acceptance evidence | New synthetic Maya Thompson and Noah Williams fixtures generated for MON-010 | Threadline-authored synthetic records. No real patient, curated showcase record, Navigator record or SNAP-5 record is modified. |

## MON-012 hosted demonstrator completion

| Item | Origin | Treatment |
|---|---|---|
| MON-012 requirement reconciliation and hosted acceptance evidence | New Threadline-authored scripts, structured evidence and documentation | Derived from the existing canonical benchmark and executed synthetic tests. No third-party application source or proprietary product asset was copied. |
| Restricted RCADS-25 definitions used in the isolated environment | Existing controlled MON-010 package created from authorised UCLA source material | Loaded only into the private synthetic evaluation database. Questionnaire wording and norm tables remain outside Git and broad evidence packages. |
| SNAP-5 dependency statement | Read-only inspection evidence from the existing Threadline SNAP-5 repository and existing versioned integration contracts | Threadline-authored reconciliation. No item wording or scoring method is copied into Monitor and no equivalence with SWAN is implied. |

## MON-015 final product quality

| Item | Origin | Treatment |
|---|---|---|
| Reviewer-facing terminology and presentation helpers | Existing Threadline design and language decisions, MON-014 limitations and current Monitor implementation | New Threadline-authored TypeScript and tests. No competitor source, proprietary external asset or instrument wording was introduced. |
| CDC synthetic centile reconciliation | Existing authorised CDC reference data and verified `cdc-lms-linear-interp-v1` implementation | New Threadline-authored append-only SQL and synthetic values independently reproduced through the existing method. Provenance and limitations remain attached to each replacement record. |
| Synthetic medication-history reconciliation | Product-owner MON-015 authority and existing Threadline fixture correction controls | New Threadline-authored synthetic examples, append-only SQL and audit records. Medication names and doses remain subject to product-owner and clinical review before expert evaluation acceptance. |

## MON-015 approved report design v2.0

| Item | Origin | Treatment |
|---|---|---|
| Five report layouts, hierarchy and interaction requirements | Product-owner approved `Threadline Monitor Report Design v2.0` package supplied through the private Threadline workspace | Reimplemented in the existing Threadline PDF and approval architecture. HTML templates and reference fixtures informed the design, but production rendering, content selection, privacy enforcement and audit controls are new Monitor code. No Yonder or competitor asset was obtained or inspected. |
| Funnel Sans report fonts | Funnel Sans files supplied in the approved package and official upstream static TTF files from the Dicotype Funnel repository | SIL Open Font License 1.1. The WOFF2 package assets, embedded TTF files and `LICENSE-Funnel-Sans.txt` are retained under `public/fonts/reports`. |
| Synthetic report examples | Existing isolated Noah, Priya, Kai and Zoe demonstration records plus bounded clinician-authored synthetic report fields | Synthetic only. Example clinical narrative is identified for product-owner and clinical review and is not represented as clinical approval or real-patient guidance. |

## UX Dan branch: Review v5 and Care structure

| Item | Origin | Treatment |
|---|---|---|
| Care, Overview, Story, Evidence and navigation presentation | Owner-supplied Review v5, explicit follow-up IA instructions, successfully read Threadline Value Proposition and Brand Promise, and existing Monitor source at `79b242f77feacdf115b378bc5f65d9a2d17b7240` | New Threadline-authored React, TypeScript, tests and documentation. Existing clinical methods, data model, scoring, security and licensing controls are preserved. No external instrument wording, norms, clinical methodology, other Threadline repository source or Yonder material is introduced. |
| Read-view and modal composition references | Mobbin screens for Copilot client detail, Heidi patient-profile editing and Fresha specific-entry editing, linked in `docs/reports/ux-dan/implementation-report.md` | Screens inspected for hierarchy and interaction composition only. No screenshots, code, branded assets, clinical options or third-party content are copied into the application. These references do not establish measured usability or accessibility. |
| Local UX examples and captures | New explicitly synthetic in-memory QA fixtures using existing Monitor contracts and the unchanged authorised synthetic instrument definition and score function | Ignored local harness and review evidence only. No curated hosted record, real patient information, credentials, environment values or restricted content enters Git. The examples are not clinically approved and do not establish backend persistence. |
| Phase 0 and draft coverage records | Canonical Review v5 source `1a01761b1473b67af1eb08d7fce609b4a707a883`, bounded live observations and local source/component checks | New review documentation preserving evidence limits. Historical benchmark classifications, expert-freeze records and release authority are unchanged. |


## Family workspace design, 4 December 2026

The product owner explicitly requested using `https://github.com/T-dotnet/threadline_nav_5.4a` and `https://threadline-nav-5-4a.vercel.app/understanding` to create Monitor's family section. Reference source commit: `1c04a266cac7420efe004f7c26e033d56ef6f73f`.

Independent Monitor implementation adapts the sidebar, child-switcher layout, typography scale, quote composition, watercolor card treatment and green palette. Three decorative watercolor assets are copied from `src/assets/images/optimized/abstract-classroom-support-900.jpg`, `src/assets/images/IMG_2947.jpeg` and `src/assets/images/IMG_2912.jpeg` at that commit. Inter 300/500 and its SIL Open Font License are copied from `docs/fonts/`. Existing licensed Fraunces remains in use. No Navigator instrument wording, scoring, patient records, inferred clinical conclusions or evidence-strength claims are copied.

The family picture uses only the selected child's parent contributions and current, approved, deliberately shared family summaries. Existing clinical methods and access controls remain authoritative. The new family subroutes present existing goals and shared reviews; no new clinical inputs or external integrations are introduced.

The owner's follow-up reference `https://threadline-nav-5-4a.vercel.app/priorities` authorises adapting the Priorities presentation from `src/components/PrioritiesPage.tsx` and `src/components/ui/TimelineItem.tsx` at the same source commit. Monitor independently implements the editorial heading, quote panel, offset timeline labels, white fact surfaces, connected-story controls and image panel using its existing family goals, updates and protected editing forms. Reference-only clinical weighting, causal relationships, percentages and fabricated priority order are excluded. Existing goal status determines Now, Paused and Earlier labels. The priority-list action opens the actual goals rather than offering a new report artifact. No new assets or instrument content are copied.

The owner also supplied `https://threadline-nav-5-4a.vercel.app/assessment` specifically for the questionnaire section. `src/components/AssessmentPage.tsx` at `1c04a266cac7420efe004f7c26e033d56ef6f73f` supplies presentation references for the preparation panel, progress indicators and expandable rows. Monitor retains its own questionnaire definitions, request identity, contributor permissions, draft-saving and previous-result contracts. No diagnostic questionnaire wording, clinical modules, invented question totals or unsupported automatic-save claims are adopted. The owner explicitly requested multiple agents for these refinements.

## Family component catalogue, 4 December 2026

The owner explicitly requested a Storybook based on `T-dotnet/threadline_nav_5.4a` and application of its UI components to local family preview 5190. The reference remains commit `1c04a266cac7420efe004f7c26e033d56ef6f73f`, verified against the repository's main ref through GitHub. The additional owner-supplied reference is `T-dotnet/threadline_nav_4a_1` at `cfc53e967774325ee4bdeaa10ad490a4b33305c7`; its rendered Home was inspected at the root and client-side Home route.

Presentation sources include `src/index.css`, `DESIGN_GUIDELINES.md` and the Button, IconButton, Input, Badge, SurfacePanel, HeroQuoteCard, ProgressRing, ProgressBar, QuestionOption, PageHeader, TimelineItem and ModalShell components. Exact 5.4a blob hashes are recorded in `src/ui/family/reference.json`. Monitor adapts their presentation in its existing masters and family-scoped components without adding a motion dependency. Existing native focus, disabled behavior, protected dismissal, source labels and patient-level boundaries remain authoritative. Secondary text and field outlines retain the more legible Monitor tokens. No Navigator patient records, instrument wording, diagnosis, scoring, clinical weighting, schedules or causal claims are adopted. No new fonts or images are copied in this change.

The owner selected the full “The picture so far” component as a shared visual reference and then clarified that each section needs its own reference-specific content and action. Section introductions therefore reuse the shared visual primitives while retaining their distinct meaning. Summary content uses only deliberately shared current family summaries and the selected child's observations. Active questionnaire answering keeps its focused form. Storybook fixtures are isolated synthetic layout examples; they do not grant clinical approval or change hosted data.


## Family Document Locker shortcut, 4 December 2026

The owner explicitly selected the lock icon in the port 5195 family topbar and requested that it open the original app's DocLocker. This authorises the child-scoped family Documents route and adaptation of the original Document Locker presentation for this local preview. The original family presentation reference remains Navigator 5.4a commit `1c04a266cac7420efe004f7c26e033d56ef6f73f`. The locally available original app files inspected for this change are `threadline-family-fresh/src/components/DocumentsPage.tsx` (SHA-256 `591f48b8ac80bc7b645e377243ce3a702205a809d52d1d874c93db6dbfc1fa62`) and `src/components/ui/FileItem.tsx` (SHA-256 `67111b7e0346fc9f9e1dfcb92936e4965dde477543bfe86ecc321bcb2e652811`). These hashes identify the actual local presentation references and do not assert that local files are unchanged upstream blobs.

Monitor independently implements the family document view with its existing approved components and tokens. Family uploads retain their actual bytes in browser-local storage, scoped to the family account and selected child. No example documents, instrument content, clinical claims, new third-party assets or clinician-restricted source documents are copied. Uploads are local to this browser and are not represented as clinically reviewed, encrypted or delivered to a clinician. Existing Care team and access settings remain reachable through Settings. The dedicated 5195 service and prior source/build checkpoint are retained for rollback; this change does not authorise hosted publication or live clinical use.

The owner subsequently selected the Document Locker upload panel on 4 December 2026 and requested restoration of its missing background image. The original presentation reference above remains pinned to Navigator 5.4a commit `1c04a266cac7420efe004f7c26e033d56ef6f73f`; the exact local asset restored is `threadline-family-fresh/src/assets/images/optimized/watercolor-bg-900.jpg`, SHA-256 `c12836700eed07c4b304278976af1a5518aeaf8bf123ee44c52f7e1b0da89f15`, copied unchanged to `public/images/family/watercolor-bg-900.jpg`. This identifies the actual local file without asserting upstream blob identity. `src/family-doclocker.css` applies its centered cover background with the existing family translucent surface token; the inner white upload container, upload handling and browser-local storage remain unchanged. This is a local 5195 presentation restoration only.
