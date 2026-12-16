# AFTERHOURS

A browser-based supernatural horror prototype set in the St. Agnes Neuropsychiatric Sanatorium.

## Current playable build

- Atmospheric title screen and session terminal.
- Solo investigation mode with keyboard movement, a flashlight and battery drain.
- Explore the ward, recover evidence, collect three fuses and reach the emergency exit.
- A pursuing entity, composure pressure, normal/nightmare difficulty, and win/defeat screens.
- Responsive layout for desktop and smaller screens.
- Realtime room adapter built around Supabase Broadcast and Presence (requires credentials).

## Controls

| Key | Action |
| --- | --- |
| W A S D / Arrow keys | Move |
| Shift | Run |
| E | Interact |
| F | Toggle flashlight |
| Esc | Leave the investigation |

## Deploy

This is a static Vercel app with one optional serverless configuration endpoint at /api/config.

Set these Vercel environment variables to enable cross-device lobbies: SUPABASE_URL and SUPABASE_ANON_KEY.

Without these values, solo mode remains playable and online-room creation is intentionally unavailable.

## Local development

Serve this directory with any static-file server. The game has no build step or npm dependencies.
