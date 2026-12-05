# Threadline Family 5197

Family parity checkpoint 5197, based on the selected 5195 source. The root URL opens family Home.

Restores the full current-story browser and earlier chapters, a paused/earlier-goal archive with resume/restart, accurate goal counts, and persistent browser-local profile, reminder preferences, consent, closure requests and structured exports. Includes the owner-approved spacing and legal-tab cleanup.

Synthetic browser-local preview. Localhost records are not copied to the hosted origin. Email/SMS verification, external product links and message delivery require a connected service.

Build app: `pnpm exec vite build --config preview/ux/vite.config.ts`
Build matching catalogue: `pnpm build-storybook:family`, then copy `storybook-family-static` into `site/storybook`.

`site/` is the verified static export deployed by Vercel. Source and export are committed together. The hosted entry is family-only; clinical production services are not connected.
