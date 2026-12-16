# AFTERHOURS — St. Agnes

A first-person horror hide-and-seek prototype inspired by the uploaded Counter-Strike hospital hide-and-seek reference.

## Current build

- First-person WebGL renderer with procedural checkerboard floor, worn hospital wall tiles, plaster, metal, fabric, wood and ceiling/light textures.
- Hospital corridors, reception, patient wards, beds, lockers, treatment furniture, service passage and EXIT area.
- Mouse-look (normal X-axis direction), pointer lock, WASD movement, sprint, crouch and jump.
- Interactable hiding spots under beds and inside lockers; press E again to leave.
- A concealed bookshelf passage that can be opened.
- Flashlight, battery, dark fog, flickering lights, footsteps, a low ambient drone and proximity heartbeat.
- Settings for rebindable keys, mouse sensitivity, invert X/Y, master volume and graphics resolution quality.
- Local solo test with a simple pursuing AI. Online multiplayer is not connected yet.

## Controls

| Action | Default |
| --- | --- |
| Move | W A S D |
| Look | Mouse |
| Sprint | Left Shift |
| Crouch | Left Ctrl |
| Jump | Space |
| Hide / interact / leave hiding spot | E |
| Flashlight | F |
| Pause / settings | Escape |

All keyboard bindings can be changed in Settings.

## Run

Serve the repository root as static files. No build step or external JavaScript library is required for the FPS renderer.