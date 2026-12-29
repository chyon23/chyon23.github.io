# chyon23.github.io

A 3D city built from a year of my GitHub contributions, under the live sky of Dhaka.
Scroll through it at **https://chyon23.github.io**.

- One building per day of the contribution graph; lit windows are days I pushed code
- Sky, sun, moon phase and weather follow the real time in Dhaka (Open-Meteo, no key)
- Procedural geometry and textures, PBR materials, GPU instancing, shadow mapping, bloom, depth of field and a scroll-driven camera, in [Three.js](https://threejs.org)

```powershell
npm install
npm run dev        # http://localhost:5173
python scripts/build_data.py   # refresh public/data.json (needs the chyon23/chyon23 profile repo next to this folder)
```

Deployed to GitHub Pages by `.github/workflows/deploy.yml` on every push and once a day.
