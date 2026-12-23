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
| `lib/building.ts` | Columns, walls and rooms of the made-up building. |
| `lib/plan.ts` | A visitor's own building: turns their answers into columns, walls and rooms |
| `lib/motion.ts` | Artificial ground shaking |
| `lib/engine.ts` | Structural calculation: decides what fails, where and when |
| `lib/risk.ts` | Repeats the calculation 20 times per quality and compares rooms |
| `lib/parts.ts` | Turns the building into 3D pieces |
| `components/Mine.tsx` | The four-step form for entering a building. Answers stay in the browser (localStorage) |
| `lib/text.ts`, `lib/form-text.ts` | All wording, in English and Bangla |
| `components/Building.tsx` | Bends the building, then hands the collapse to Rapier |
| `components/material.ts` | Shader for cracks, falling plaster, bare steel and the cut-away |

`npm run check` tests the engine across ground-floor types, qualities and shaking levels.

## Limits

Visitors' own buildings must be rectangles. Column size and quality are guessed when they do not know them.

No structural engineer has reviewed this. It compares, it does not certify. The room weights, the energy rule
for crushed storeys and the tuning against November 2025 are judgement calls, marked as such in the code.
