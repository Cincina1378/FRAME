# FLAME

FLAME is a multi-file social video platform project. The GitHub repository remains named `FRAME`; the product and website branding are FLAME.

## Application structure

- `index.html` — application shell and dialogs.
- `src/app.js` — UI event wiring and page behavior.
- `src/styles.css` — responsive dark interface.
- `src/components/icons.js` — custom SVG icon family (no generic emoji iconography).
- `src/lib/supabase.js` — shared Supabase client.
- `src/services/` — authentication support, uploads, feed, stories, comments, subscriptions, messaging, notifications, family controls, live preview, moderation and annual recap.
- `supabase/functions/` — server-side username login, invitations, email, developer authentication/GitHub access, family verification and role assignment.
- `supabase/migrations/` — schema and security changes.

## Connected platform services

- Supabase project: `ymvengayvadnsfuzcmuc` (Frankfurt).
- Vercel project: `frame-domain`, connected to this GitHub repository.
- Media bucket: `flame-media`, public read and user-folder write isolation.
- Video uploads support MP4, WebM and MOV. Current free-tier file limit is 50 MB per video and 8 MB per thumbnail.
- Public video feed, video/Shorts/film categories, stories, comments, likes, subscriptions, chapters, creator-uploaded captions and audio dubs are connected to their data services.
- Account login supports username or email plus password. Public registration is closed after the first founder account; new accounts are created through founder invitations.
- First platform account is marked founder, verified and developer. Client-side role/tick changes are blocked by database protection.
- Founder admin tools support multi-account feature assignment and platform-role assignment.
- Developer panel has a separate PBKDF2-hashed password gate and a GitHub editor interface.

## Email sender

The configured FLAME sender address is `flameflamee1@gmail.com`. The email Edge Functions use Gmail SMTP. Before invites and notification emails can actually be sent, set `GMAIL_APP_PASSWORD` as a Supabase Edge Function secret. Do not commit or paste that secret into source code or chat.

## Developer GitHub editor

The developer panel uses the fixed repository `Cincina1378/FRAME`. To enable in-site read/write operations, set a fine-grained `GITHUB_TOKEN` as a Supabase Edge Function secret with repository Contents read/write permission. The token is never stored in browser code.

## Canva branding

The cover embeds the latest Canva design named **FLAME Logo** (design ID `DAHdne1C9wI`) rather than drawing a substitute mark. The Canva embed requires the design to remain shareable.

## Current implementation boundaries

This is an active build, not a completed production platform. The following require additional work or infrastructure:
- Full live video broadcast transport/SFU; current live studio provides camera/screen preview and device-pairing UI only.
- Video transcoding, adaptive bitrate/4K renditions, resumable uploads, CDN delivery and long-form media processing.
- Automatic AI dubbing, speech translation and video AI require an approved inference service; no paid AI API has been connected.
- Full group-chat UI, voice/video calls, watch-together transport, advanced ad insertion, analytics dashboards and complete moderation workflows.
- Family adult eligibility currently requires a separately verified 18+ profile; age verification itself is not automated.
- Email delivery is implemented but remains inactive until the SMTP secret is configured.
- In-site GitHub editing remains inactive until the GitHub token secret is configured.

The project avoids demo/sample videos. Empty feeds remain empty until real users publish content.
