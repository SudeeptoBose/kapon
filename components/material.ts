import * as THREE from "three";

/** Shared by the visible material and the shadow material. */
export const uniforms = {
  uCut: { value: 100 },
  uXray: { value: 0 },
  uStrain: { value: 0 },
};

const vertexHead = /* glsl */ `
attribute vec3 aSize;
attribute vec3 aTint;
attribute vec2 aInfo; // kind, damage
attribute float aBase;
varying vec3 vP; varying vec3 vFace; varying vec3 vSize; varying vec3 vTint; varying vec2 vInfo; varying float vY;
`;
const vertexBody = /* glsl */ `
vP = position * aSize; vFace = normal; vSize = aSize; vTint = aTint; vInfo = aInfo; vY = aBase + vP.y;
`;
const fragmentHead = /* glsl */ `
uniform float uCut; uniform float uXray; uniform float uStrain;
varying vec3 vP; varying vec3 vFace; varying vec3 vSize; varying vec3 vTint; varying vec2 vInfo; varying float vY;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return noise(p)*.55 + noise(p*2.1+7.)*.28 + noise(p*4.3+3.)*.17; }
float bayer(vec2 p){ vec2 a = floor(mod(p, 4.)); return fract((a.x*2. + a.y*3. + mod(a.x*a.y, 2.)*5.) / 16. + .03); }
void cutaway(){
  if (vY > uCut) discard;
  bool see = vInfo.x > 1.5 && vInfo.x < 2.5;
  if (uXray > .01 && !see && bayer(gl_FragCoord.xy) < uXray * .82) discard;
}
`;
const surface = /* glsl */ `
{
  vec3 n = abs(vFace);
  vec2 uv = n.x > .5 ? vP.zy : (n.y > .5 ? vP.xz : vP.xy);
  vec2 dim = n.x > .5 ? vSize.zy : (n.y > .5 ? vSize.xz : vSize.xy);
  float kind = vInfo.x, d = vInfo.y;
  vec2 seed = uv + vTint.xy * 13. + vSize.xz * 3.;
  float grain = fbm(seed * 2.2);
  vec3 col = vTint * (.93 + .12 * grain);
  if (kind > .5 && kind < 1.5) {
    // Brick wall under plaster: hairlines, then diagonal cracks, then plaster drops off.
    vec2 q = uv / max(dim, vec2(.2)) * 2.;
    float warp = (fbm(seed * 3.) - .5) * .7;
    float x1 = abs(q.x - q.y + warp), x2 = abs(q.x + q.y + warp);
    float w = d * .06;
    // Lines never get thinner than a pixel; they fade instead, so they do not sparkle from afar.
    float near = min(x1, x2), px = fwidth(near);
    float crack = (1. - smoothstep(w * .4, max(w, px * 1.5), near)) * clamp(w / px, .0, 1.);
    float field = fbm(seed * 1.6 + 4.), ridge = abs(field - .5), rp = fwidth(field), rw = .03 * d;
    crack = max(crack, (1. - smoothstep(.0, max(rw, rp * 1.5), ridge)) * clamp(rw / rp, .0, 1.));
    crack *= step(.1, d);
    float bare = smoothstep(.0, .06, d * 1.05 - .28 - fbm(seed * 1.4 + 9.));
    vec2 b = vec2(uv.x / .25, uv.y / .083); b.x += mod(floor(b.y), 2.) * .5;
    vec2 e = abs(fract(b) - .5);
    float mortar = max(step(.46, e.x), step(.4, e.y));
    vec3 brick = mix(vec3(.62,.2,.11), vec3(.78,.31,.18), hash(floor(b)));
    brick = mix(brick, vec3(.7,.63,.54), mortar);
    col = mix(col, brick, bare);
    col = mix(col, vec3(.13,.1,.08), crack * .9);
  } else if (kind > 1.5 && kind < 2.5) {
    // Column: concrete spalls at the top and bottom first and shows the steel.
    float end = smoothstep(.75, .0, vSize.y * .5 - .3 - abs(vP.y));
    float gone = smoothstep(.0, .07, d * end * 1.15 - .22 - fbm(seed * 5.) * .75);
    float across = n.x > .5 ? vP.z : vP.x;
    float bar = 1. - smoothstep(.012, .02, abs(abs(across) - .09));
    float tie = 1. - smoothstep(.008, .014, abs(fract(vP.y / .2) - .5) * .2);
    vec3 core = mix(vec3(.42,.37,.32) * (.7 + .5 * noise(seed * 22.)), vec3(.4,.16,.07), max(bar, tie));
    float crack = (1. - smoothstep(.0, .03 * d, abs(fbm(seed * 4.) - .5))) * step(.12, d) * end;
    col = mix(col, vec3(.15,.12,.1), crack);
    col = mix(col, core, gone);
  } else if (kind > 5.5) {
    // Floor slab or roof: long cracks that open up when it is jolted by a landing.
    float field = fbm(uv * .42 + vTint.xy * 5.), ridge = min(abs(field - .5), abs(fbm(uv * .37 + 21.) - .47));
    float rp = fwidth(ridge), rw = .022 * d;
    col = mix(col, vec3(.13,.11,.09), (1. - smoothstep(.0, max(rw, rp * 1.5), ridge)) * clamp(rw / max(rp, 1e-4), .0, 1.) * step(.05, d));
  } else if (kind > 4.5) {
    vec2 b = vec2(uv.x / .25, uv.y / .083); b.x += mod(floor(b.y), 2.) * .5;
    vec2 e = abs(fract(b) - .5);
    col = mix(mix(vec3(.62,.2,.11), vec3(.8,.33,.2), hash(floor(b))), vec3(.72,.65,.56), max(step(.46, e.x), step(.4, e.y)) * .8);
    col = mix(col, vTint, step(.62, fbm(seed * 2.)) * .8);
  }
  if (uStrain > .001) {
    vec3 calm = vec3(.09,.42,.36), warn = vec3(.96,.7,.16), bad = vec3(.78,.13,.08);
    vec3 ramp = d < .5 ? mix(calm, warn, d * 2.) : mix(warn, bad, d * 2. - 1.);
    bool counts = kind > .5 && kind < 2.5;
    col = mix(col, counts ? ramp : vec3(.86,.88,.84), uStrain);
  }
  // Sliced walls show a solid dark cut, like an architect's section.
  if (!gl_FrontFacing) col = vec3(.035,.11,.09);
  diffuseColor.rgb = col;
}
`;

function patch(material: THREE.Material, full: boolean) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = vertexHead + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${vertexBody}`);
    shader.fragmentShader =
      fragmentHead +
      shader.fragmentShader
        .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\ncutaway();`)
        .replace("#include <color_fragment>", full ? `#include <color_fragment>\n${surface}` : "#include <color_fragment>");
  };
  material.customProgramCacheKey = () => (full ? "kapon-full" : "kapon-depth");
  return material;
}

export const buildingMaterial = () =>
  patch(new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0, side: THREE.DoubleSide }), true) as THREE.MeshStandardMaterial;

export const shadowMaterial = () =>
  patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), false) as THREE.MeshDepthMaterial;
