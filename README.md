# FLAME

FLAME is a social video platform project. The GitHub repository remains named `FRAME`; the product name is FLAME.

## Current structure

- `index.html` — current web entry point and interface.
- `src/lib/supabase.js` — shared Supabase client.
- `src/services/device-accounts.js` — remembers up to five account labels on this device (username and email only; never passwords).
- `src/services/presence.js` — authenticated foreground heartbeat.
- `src/services/video-upload.js` — authenticated upload of videos and thumbnails to Supabase Storage, followed by a public video record.
- `supabase/functions/username-login/index.ts` — server-side username-to-auth identity resolution; does not return the user's email address.
- `supabase/migrations/` — database changes tracked alongside the project.

## Authentication

Signup uses username, email, and password. Passwords are handled by Supabase Auth and are never written to local storage or the profiles table. Sign-in supports username or email plus password. Email confirmation behavior depends on the Supabase Auth project's email settings.

## Security notes

- The browser uses only the Supabase publishable key.
- The username-login Edge Function uses Supabase's server-side environment credentials and returns an Auth session, not the account email.
- Profile role/tick fields are protected from client-side updates.
- The founder banner is immutable through client profile updates.
- Remembered accounts store labels only, never passwords or access tokens.

## Development status

This is an active build, not a completed platform. Direct video and thumbnail upload plus the public video feed are connected. Transcoding, adaptive streaming, resumable uploads, messaging, live streaming, moderation workflows, family controls, and the remaining FLAME modules still need implementation and end-to-end testing. The current upload limit is 50 MB per video.
