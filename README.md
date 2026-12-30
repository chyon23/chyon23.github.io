# chyon23.github.io

My portfolio as a 3D river valley, in the live light and weather of Dhaka.
Scroll downstream at **https://chyon23.github.io**.

- Every lily leaf is one day of my GitHub year; a shapla flower opens on days with contributions
- A swarm of points gathers into two charts: my last 30 days on GitHub, and a hypnogram (illustrative) for my thesis
- Noise-displaced terrain and waves, procedural trees, houses and boat, instanced foliage, PBR materials, shadow mapping, a mirrored water shader, volumetric light shafts, emissive lanterns and GPU particles, in [Three.js](https://threejs.org)
- `?hour=17.1` opens the valley at a chosen hour; `?clean` hides the text

```powershell
npm install
npm run dev        # http://localhost:5173
python scripts/build_data.py   # refresh public/data.json (needs the chyon23/chyon23 profile repo next to this folder)
```

Deployed to GitHub Pages by `.github/workflows/deploy.yml` on every push and once a day.

## River loops for the GitHub profile

A README cannot run WebGL, so the river at the bottom of [my profile](https://github.com/chyon23) is filmed from this scene code: `studio/river.js` draws it, one small AVIF loop per moment of the day. With the dev server on port 5199 (`npm run dev -- --port 5199`):

```sh
node scripts/render_river.mjs frames sunset=17.55,90,0,112   # name=hour, loop frames, first, last; "12w" is rain
python scripts/river_loops.py frames ../github-profile/assets sunset
```
