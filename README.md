# Lampkeeper

A VR arcade game for Meta Quest 3 that runs in the headset's browser (WebXR, three.js).
You stand on a lighthouse above the clouds and defend its lights, with a flare pistol in one hand and a blade in the other.

| Enemy | What to do |
| --- | --- |
| Moth | Shoot it, or slash it for bonus points |
| Ember moth | Shoot it. Dodge its embers, or bat them back with the blade |
| Beetle | Slash it. Shots bounce off |

Eight kills in a row raise the score multiplier, up to x8. Getting hit resets it and puts out a lantern. Every third wave relights one.

## Controls

| | Quest controllers | Mouse and keyboard |
| --- | --- | --- |
| Shoot | Trigger on the pistol hand | Click |
| Slash | Swing the blade | Space or right click |
| Dodge | Move your head | A / D |
| Swap hands | Squeeze a grip in the menu | |

## Run it

Needs Node 22.12 or newer.

```sh
npm install
npm run dev        # http://localhost:5173, mouse play
npm run dev:wifi   # https, for a Quest on the same Wi-Fi
npm test
npm run build
```

With `dev:wifi`, open the printed `https://192.168...` address in the Quest browser and accept the certificate warning. WebXR only works on secure pages, which is why this mode uses https.

`http://localhost:5173/?emulate` runs the game on a simulated Quest 3 (development only).

## Publish it

`.github/workflows/deploy.yml` tests, builds and deploys every push to `main`. Turn it on once under **Settings > Pages > Source: GitHub Actions**.

## Code

- `src/tuning.js`: speeds, points, wave sizes. Start here to change the difficulty.
- `src/sim.js`: the rules, with no rendering. Covered by `test/`.
- `src/actors.js`, `src/weapons.js`, `src/world.js`, `src/hud.js`: what you see.
- `src/input.js`: headset controllers and mouse.
- `src/audio.js`: synthesised sound and music.
- `src/main.js`: ties it together.
