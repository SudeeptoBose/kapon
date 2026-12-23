"use client";
import { useMemo } from "react";
import * as THREE from "three";

const MAX = 420;

/** One shared pool of soft dust clouds. */
class DustPool {
  position = new Float32Array(MAX * 3);
  look = new Float32Array(MAX * 3); // size, opacity, seed
  speed = new Float32Array(MAX * 3);
  age = new Float32Array(MAX).fill(99);
  life = new Float32Array(MAX).fill(1);
  grow = new Float32Array(MAX);
  next = 0;
  geometry: THREE.BufferGeometry | null = null;

  puff(x: number, y: number, z: number, count: number, size: number, rand: () => number) {
    for (let k = 0; k < count; k++) {
      const i = this.next++ % MAX;
      this.position.set([x + (rand() - 0.5) * size, Math.max(0.2, y + (rand() - 0.5) * size), z + (rand() - 0.5) * size], i * 3);
      const out = Math.atan2(z - 5.4, x - 7.2) + (rand() - 0.5);
      const v = 0.5 + rand() * size;
      this.speed.set([Math.cos(out) * v, 0.25 + rand() * 0.5, Math.sin(out) * v], i * 3);
      this.age[i] = 0;
      this.life[i] = 2.5 + rand() * 3.5;
      this.grow[i] = size * (0.8 + rand());
      this.look[i * 3 + 2] = rand() * 40;
    }
  }
  clear() {
    this.age.fill(99);
    this.step(0.0001);
  }
  step(dt: number) {
    if (dt <= 0) return;
    for (let i = 0; i < MAX; i++) {
      const p = (this.age[i] += dt) / this.life[i];
      if (p >= 1) {
        this.look[i * 3 + 1] = 0;
        continue;
      }
      const slow = Math.exp(-dt * 0.9);
      for (let k = 0; k < 3; k++) {
        this.position[i * 3 + k] += this.speed[i * 3 + k] * dt;
        this.speed[i * 3 + k] *= slow;
      }
      this.look[i * 3] = this.grow[i] * (0.6 + 1.9 * Math.sqrt(p));
      this.look[i * 3 + 1] = Math.min(1, p * 8) * (1 - p) * 0.42;
    }
    if (this.geometry) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.look.needsUpdate = true;
    }
  }
}
export const dust = new DustPool();

export default function Dust() {
  const object = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(dust.position, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("look", new THREE.BufferAttribute(dust.look, 3).setUsage(THREE.DynamicDrawUsage));
    dust.geometry = g;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec3 look; varying vec2 vLook;
        void main(){ vLook = look.yz; vec4 p = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * p; gl_PointSize = look.y <= .001 ? 0. : look.x * projectionMatrix[1][1] * ${"HEIGHT"} / -p.z; }`.replace("HEIGHT", "520."),
      fragmentShader: /* glsl */ `
        varying vec2 vLook;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.;
          float c = n(gl_PointCoord * 3. + vLook.y) * .6 + n(gl_PointCoord * 7. + vLook.y) * .4;
          float a = smoothstep(1., .15, r + (c - .5) * .7) * vLook.x;
          if (a < .004) discard;
          gl_FragColor = vec4(mix(vec3(.52,.47,.41), vec3(.8,.77,.7), c), a);
          #include <colorspace_fragment>
        }`,
    });
    const points = new THREE.Points(g, m);
    points.frustumCulled = false;
    points.renderOrder = 5;
    return points;
  }, []);
  return <primitive object={object} />;
}
