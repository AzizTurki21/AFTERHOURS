# AFTERHOURS — St. Agnes Hospital

A browser-based, first-person 3D horror hide-and-seek prototype inspired by classic custom Counter-Strike hospital maps. This is an original map and implementation, not a copy of the reference map.

## Current build

- Four-wing hospital layout with 16 ward/service rooms, long connecting corridors, reception and emergency exit.
- First-person mouse-look with pointer lock, keyboard movement, sprint, crouch, jump and stamina.
- Procedural PBR-style surfaces: checkerboard floor tiles, ceramic wall tiles, worn plaster, metal, fabric, wood and ceiling panels; normal maps are generated from the surface textures.
- Static directional shadows plus a moving flashlight that casts refreshed shadows, flickering lights, fog, dust and cinematic tone mapping.
- Procedurally modelled beds, lockers, supply cabinets, curtains, desks, IV poles, monitors, wheelchairs, carts and a first-person knife/hand viewmodel.
- Hiding under beds, inside lockers and cabinets, behind privacy curtains, beneath desks and inside low service vents; doors animate when entering/exiting. The Seeker can inspect a specific hiding place and expose a player inside it.
- Four concealed bookcase passages leading to hidden treatment chambers.
- Solo training with an AI Seeker that follows footsteps/noise, pathfinds through the hospital and pauses to search the last heard hiding area.
- Online room codes using Supabase Realtime Broadcast and Presence (2–8 player room target); host selects a random Seeker, 30-second hiding phase, 6-minute hunt, player-state sync and catch/round events.
- Rebindable controls, mouse sensitivity and inversion, volume and graphics presets.
- Procedural WebAudio ambience, footsteps, heartbeat, door/locker creaks and sting cues. No remote audio files are required.

## Controls

Default controls: WASD move, mouse look, Shift sprint, Left Ctrl crouch, Space jump, E hide/interact, F flashlight, Esc settings. The Seeker can tag with left mouse by default; rebind this in Settings.

## Multiplayer configuration

Vercel environment variables (already configured on the connected project):

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (public publishable key)

Room communication uses Supabase Realtime public channels with Presence and Broadcast. Hiding state, room membership, player movement, footstep cues, catch events and round results are synchronized directly between clients. This is a playable network prototype, not yet a server-authoritative competitive game; it should not be treated as cheat-proof.

## Run locally

Serve the repository root with any static HTTP server. The Three.js module is loaded from a public CDN at runtime; Supabase's browser client is imported only when a player creates or joins a room.

## Known limitations

This is a procedural 3D prototype, not a finished AAA/photogrammetry game. Character and environment models are assembled from custom geometry and generated materials. Full mocap animation, authored GLB asset packs, advanced volumetric lighting, server-authoritative anti-cheat, dedicated matchmaking and two-client production soak testing remain future production work.