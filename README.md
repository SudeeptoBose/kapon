# Kapon (কাঁপন)

A website that shakes a typical Dhaka apartment building, shows what gives way first and compares the rooms in a flat.
Next.js, React Three Fiber, Three.js shaders and Rapier.

## Run it

    npm install
    npm run dev        # then open http://localhost:3000

`npm run build` writes a plain static site to `out/` that any web host can serve.
`ASSET_PREFIX=. npm run build` makes a copy that also works from a sub-folder.

## How it fits together

| File | Job |
| --- | --- |
| `lib/building.ts` | Columns, walls and rooms of the made-up building. Swap this for a real one. |
| `lib/motion.ts` | Artificial ground shaking |
| `lib/engine.ts` | Structural calculation: decides what fails, where and when |
| `lib/risk.ts` | Repeats the calculation 20 times per quality and compares rooms |
| `lib/parts.ts` | Turns the building into 3D pieces |
| `components/Building.tsx` | Bends the building, then hands the collapse to Rapier |
| `components/material.ts` | Shader for cracks, falling plaster, bare steel and the cut-away |

`npm run check` tests the engine across ground-floor types, qualities and shaking levels.

## Limits

No structural engineer has reviewed this. It compares, it does not certify. The room weights, the energy rule
for crushed storeys and the tuning against November 2025 are judgement calls, marked as such in the code.
