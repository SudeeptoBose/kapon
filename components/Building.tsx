"use client";
import { useFrame } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import type { RigidBody } from "@dimforge/rapier3d-compat";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { SLAB } from "@/lib/building";
import { FailureEvent, Result } from "@/lib/engine";
import { random } from "@/lib/motion";
import { buildParts, KIND, Part } from "@/lib/parts";
import { exaggerationOf } from "@/lib/sway";
import { useSim } from "@/lib/store";
import { dust } from "./Dust";
import { buildingMaterial, shadowMaterial, uniforms } from "./material";

const SPARE = 2000;
const FALL_TIME = 9;

interface Slot { mesh: THREE.InstancedMesh; index: number }
interface Loose { body: RigidBody; slot: Slot; size: THREE.Vector3; offset?: THREE.Matrix4 }
/** A piece of a storey that is being squashed between the slab below and the building coming down on it. */
interface Crumple { i: number; start: THREE.Matrix4; squash: boolean; breakAt: number; room: number; top: number; shove: THREE.Vector3 }
interface Block { body: RigidBody; parts: { i: number; local: THREE.Matrix4 }[]; low: number; fast: number; born: number }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const TINT = new THREE.Color();

export default function Building({ result }: { result: Result }) {
  const { rapier } = useRapier();
  const rebuild = useSim((s) => s.rebuild);
  const { width, depth, storey: storeyHeight, columns } = result.config.plan;
  const parts = useMemo(() => buildParts(result.config), [result]);

  const model = useMemo(() => {
    const boxes = parts.map((p, i) => ({ p, i })).filter((o) => o.p.shape === "box");
    const tubes = parts.map((p, i) => ({ p, i })).filter((o) => o.p.shape === "tube");
    const make = (geometry: THREE.BufferGeometry, list: { p: Part; i: number }[], spare: number) => {
      const count = list.length + spare;
      const size = new Float32Array(count * 3), tint = new Float32Array(count * 3), info = new Float32Array(count * 2), base = new Float32Array(count);
      list.forEach(({ p }, k) => {
        size.set([p.sx, p.sy, p.sz], k * 3);
        TINT.set(p.color);
        tint.set([TINT.r, TINT.g, TINT.b], k * 3);
        info[k * 2] = p.kind;
        base[k] = p.storey * storeyHeight + p.y;
      });
      const g = geometry;
      g.setAttribute("aSize", new THREE.InstancedBufferAttribute(size, 3));
      g.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 3));
      g.setAttribute("aInfo", new THREE.InstancedBufferAttribute(info, 2).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute("aBase", new THREE.InstancedBufferAttribute(base, 1));
      const mesh = new THREE.InstancedMesh(g, buildingMaterial(), count);
      mesh.customDepthMaterial = shadowMaterial();
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      for (let k = 0; k < count; k++) mesh.setMatrixAt(k, HIDE);
      return mesh;
    };
    const box = make(new THREE.BoxGeometry(1, 1, 1), boxes, SPARE);
    const tube = make(new THREE.CylinderGeometry(0.5, 0.5, 1, 20), tubes, 0);
    const slots: Slot[] = [];
    boxes.forEach((o, k) => (slots[o.i] = { mesh: box, index: k }));
    tubes.forEach((o, k) => (slots[o.i] = { mesh: tube, index: k }));
    return { box, tube, slots, firstSpare: boxes.length };
  }, [parts, storeyHeight]);

  useEffect(() => () => {
    for (const m of [model.box, model.tube]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }, [model]);

  const sim = useRef<ReturnType<typeof create> | null>(null);

  function create() {
    // A world of our own: it is made and freed together with this run, whatever React does around it.
    const world = new rapier.World({ x: 0, y: -9.81, z: 0 });
    const n = result.config.floors;
    const frames = result.frames!;
    const ex = exaggerationOf(result);
    const rand = random(result.config.seed * 31 + 5);
    const matrix = parts.map(() => new THREE.Matrix4());
    const gone = new Uint8Array(parts.length);
    const held = new Int32Array(parts.length).fill(-1); // which falling block carries the part
    const loose: Loose[] = [];
    const blocks: Block[] = [];
    const bodies: RigidBody[] = [];
    let spare = 0, acc = 0, nextEvent = 0, collapsedAt = -1, stage = 0, stageTime = 0;
    const floorsUp: RigidBody[] = [];
    let landed = false, over = false;
    let crumpling: Crumple[] = [], ceilingStart = new THREE.Matrix4(), budget = SPARE, wreck = 0;
    const props: RigidBody[] = [];

    const fixed = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => {
      const body = world.createRigidBody(rapier.RigidBodyDesc.fixed().setTranslation(x, y, z));
      world.createCollider(rapier.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.9), body);
      bodies.push(body);
      return body;
    };
    fixed(width / 2, -0.5, depth / 2, 60, 0.5, 60);
    for (let s = 1; s <= n; s++) floorsUp[s] = fixed(width / 2, s * storeyHeight - SLAB / 2, depth / 2, width / 2 + 0.1, SLAB / 2, depth / 2 + 0.1);

    const info = (i: number, damage: number) => {
      const { mesh, index } = model.slots[i];
      (mesh.geometry.attributes.aInfo as THREE.InstancedBufferAttribute).setY(index, damage);
    };
    const place = (i: number, m: THREE.Matrix4) => model.slots[i].mesh.setMatrixAt(model.slots[i].index, m);
    // Put every instance back.
    for (let k = 0; k < SPARE; k++) model.box.setMatrixAt(model.firstSpare + k, HIDE);

    const drop = (body: RigidBody) => {
      const k = bodies.indexOf(body);
      if (k >= 0) {
        bodies.splice(k, 1);
        world.removeRigidBody(body);
      }
    };

    const setPiece = (index: number, size: THREE.Vector3, color: string, kind: number, damage: number) => {
      const g = model.box.geometry.attributes as Record<string, THREE.InstancedBufferAttribute>;
      TINT.set(color);
      g.aSize.setXYZ(index, size.x, size.y, size.z);
      g.aTint.setXYZ(index, TINT.r, TINT.g, TINT.b);
      g.aInfo.setXY(index, kind, damage);
      g.aBase.setX(index, 0);
      for (const key of ["aSize", "aTint", "aInfo", "aBase"]) g[key].needsUpdate = true;
    };

    /** Break one part into rubble that Rapier takes over. */
    const shatter = (i: number, shove: THREE.Vector3, animate: boolean, lid = Infinity) => {
      if (gone[i]) return;
      gone[i] = 1;
      place(i, HIDE);
      if (!animate) return;
      const p = parts[i];
      const long = Math.max(p.sx, p.sy, p.sz);
      const wall = p.kind === KIND.wall, column = p.kind === KIND.column, glass = p.kind === KIND.glass, plate = p.ceiling;
      // Thin window and balcony bars: enough survive to read as twisted metal.
      if (long < 0.3 || (p.kind === KIND.metal && Math.min(p.sx, p.sz) < 0.05 && rand() < 0.7)) return;
      matrix[i].decompose(P, Q, S);
      const origin = P.clone(), turn = Q.clone();
      // Coarser rubble when a lot is breaking, so that no storey runs out of pieces.
      const full = budget - spare < 260;
      const unit = plate ? 2.7 : glass ? 0.7 : full ? 1.6 : wreck > 2 ? 1.15 : 0.8;
      const grid = (v: number) => (wall || plate || glass ? Math.max(1, Math.min(6, Math.round(v / unit))) : 1);
      const nx = grid(p.sx), nz = grid(p.sz), ny = column ? 3 : grid(p.sy);
      for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) for (let c = 0; c < nz; c++) {
        if (spare >= SPARE) return;
        const j = 0.84 + rand() * 0.14;
        const cut = (v: number, k: number) => (v / k) * (k > 1 && v / k > 0.3 ? j : 1);
        const size = new THREE.Vector3(cut(p.sx, nx), cut(p.sy, ny), cut(p.sz, nz));
        const at = new THREE.Vector3(((a + 0.5) / nx - 0.5) * p.sx, ((b + 0.5) / ny - 0.5) * p.sy * Math.min(1, S.y / p.sy), ((c + 0.5) / nz - 0.5) * p.sz).applyQuaternion(turn).add(origin);
        // Keep new rubble out of the ground and below the slab that is pressing down.
        at.y = Math.max(size.y / 2 + 0.01, Math.min(at.y, lid - size.y / 2));
        const loosen = plate ? 0.25 : 1;
        const body = world.createRigidBody(
          rapier.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(turn)
            .setLinvel(shove.x + (rand() - 0.5) * 1.2 * loosen, shove.y + rand() * 0.4 * loosen, shove.z + (rand() - 0.5) * 1.2 * loosen)
            .setAngvel({ x: (rand() - 0.5) * 3 * loosen, y: (rand() - 0.5) * 2 * loosen, z: (rand() - 0.5) * 3 * loosen }).setAngularDamping(0.4),
        );
        world.createCollider(rapier.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2).setDensity(300).setFriction(0.85).setRestitution(0.02), body);
        bodies.push(body);
        const slot = { mesh: model.box, index: model.firstSpare + spare++ };
        setPiece(slot.index, size, p.color, wall ? KIND.brick : column || plate ? KIND.column : p.kind, wall || column || plate ? 0.95 : 0);
        loose.push({ body, slot, size });
      }
      if (wall || column) dust.puff(origin.x, origin.y, origin.z, wreck > 2 ? 1 : 2, 1.1, rand);
    };

    /** Let a whole object fall in one piece, such as a water tank. */
    const release = (i: number, shove: THREE.Vector3, animate: boolean) => {
      if (gone[i]) return;
      gone[i] = 1;
      if (!animate) return place(i, HIDE);
      const p = parts[i], size = new THREE.Vector3(p.sx, p.sy, p.sz);
      matrix[i].decompose(P, Q, S);
      const body = world.createRigidBody(rapier.RigidBodyDesc.dynamic().setTranslation(P.x, P.y, P.z).setRotation(Q)
        .setLinvel(shove.x, shove.y, shove.z).setAngvel({ x: shove.z * 0.7, y: 0, z: -shove.x * 0.7 }).setAngularDamping(0.3));
      world.createCollider(rapier.ColliderDesc.cylinder(p.sy / 2, p.sx / 2).setDensity(500).setFriction(0.7).setRestitution(0.05), body);
      bodies.push(body);
      loose.push({ body, slot: model.slots[i], size });
    };

    const breakWall = (storey: number, id: string, force: number, animate: boolean) => {
      const index = result.walls[storey].findIndex((w) => w.id === id);
      parts.forEach((p, i) => {
        if (p.storey === storey && p.wall === index) shatter(i, new THREE.Vector3(p.out[0] * force, 0, p.out[1] * force), animate);
      });
    };

    /** The railing, the brick stair head or the water tanks come off the roof. */
    const breakRoof = (what: "parapet" | "head" | "tank", animate: boolean) => {
      const side = rand() < 0.5 ? -1 : 1;
      parts.forEach((p, i) => {
        if (what === "parapet") {
          if (p.parapet && Math.sin(i * 12.9) > -0.2) shatter(i, new THREE.Vector3(p.out[0] * 1.9, 0.3, p.out[1] * 1.9), animate);
        } else if (what === "head" && p.roof === "head") shatter(i, new THREE.Vector3(p.out[0] * 1.4, 0, p.out[1] * 1.4), animate);
        // The tanks stand on the stair head, so they go with it.
        else if (p.roof === "tank") release(i, new THREE.Vector3(side * (1.6 + rand()), 0.4, 1.8), animate);
      });
    };

    /** Everything from the slab under `level` upwards becomes one falling body. */
    const makeBlock = (level: number, vel: THREE.Vector3, spin: THREE.Vector3) => {
      const mine = parts.map((p, i) => ({ p, i })).filter(({ p, i }) =>
        !gone[i] && (p.storey === level - 1 ? p.ceiling : p.storey >= level));
      if (!mine.length) return;
      const frame = rigid(slabOf(level));
      frame.decompose(P, Q, S);
      const inverse = frame.clone().invert();
      const body = world.createRigidBody(
        rapier.RigidBodyDesc.dynamic().setTranslation(P.x, P.y, P.z).setRotation(Q)
          .setLinvel(vel.x, vel.y, vel.z).setAngvel(spin).setAngularDamping(0.5).setLinearDamping(0.05).setCcdEnabled(true),
      );
      const collider = (x: number, y: number, z: number, hx: number, hy: number, hz: number, density: number) =>
        world.createCollider(rapier.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setDensity(density).setFriction(1).setRestitution(0), body);
      // Slabs and columns where they are now: storeys crushed earlier have already closed up.
      for (let s = level; s <= n; s++) {
        const slab = slabOf(s);
        if (slab < 0 || gone[slab]) continue;
        const at = new THREE.Vector3().setFromMatrixPosition(matrix[slab]).applyMatrix4(inverse);
        collider(at.x, at.y, at.z, width / 2 + 0.15, SLAB / 2, depth / 2 + 0.15, 500);
        if (s < n && !result.crushed.slice(0, stage + 1).includes(s))
          for (const c of columns) collider(at.x + c.x - width / 2, at.y + storeyHeight / 2, at.z + c.z - depth / 2, c.bx / 2, storeyHeight / 2 - SLAB, c.bz / 2, 300);
      }
      bodies.push(body);
      const id = blocks.length;
      blocks.push({
        body, low: level, fast: 0, born: collapsedAt,
        parts: mine.map(({ i }) => {
          held[i] = id;
          return { i, local: inverse.clone().multiply(matrix[i]) };
        }),
      });
    };

    const slabOf = (level: number) => parts.findIndex((p) => p.storey === level - 1 && p.ceiling && p.sx > width && p.sz > depth);
    const rigid = (i: number) => {
      matrix[i].decompose(P, Q, S);
      return new THREE.Matrix4().compose(P, Q, new THREE.Vector3(1, 1, 1));
    };

    /** Hand a storey over to be squashed. It only turns to rubble as the slab above reaches it. */
    const crush = (storey: number, vel: THREE.Vector3) => {
      finishCrumpling();
      wreck++;
      budget = Math.min(SPARE, Math.round((SPARE * wreck) / (result.crushed.length + 1)) + 100);
      ceilingStart = rigid(slabOf(storey + 1));
      // Columns that failed last keep propping their corner for a moment, which tips the building.
      const last = stage === 0 ? result.collapse!.order.slice(-3) : [];
      const order = result.collapse!.order;
      const wallBreak = new Map<number, number>();
      parts.forEach((p, i) => {
        if (p.storey !== storey || p.ceiling || gone[i]) return;
        held[i] = 9999;
        const attached = p.kind === KIND.column || p.wall >= 0;
        if (p.wall >= 0 && !wallBreak.has(p.wall)) wallBreak.set(p.wall, 0.68 + rand() * 0.22);
        const breakAt = p.kind === KIND.column
          ? last.includes(p.column) ? 0.72 : 0.96 - (order.indexOf(p.column) / order.length) * 0.16
          : p.wall >= 0 ? wallBreak.get(p.wall)! + (rand() - 0.5) * 0.12 : 0;
        crumpling.push({
          i, start: matrix[i].clone(), squash: attached, breakAt,
          room: storeyHeight - SLAB - p.y, top: p.sy / 2,
          shove: new THREE.Vector3(vel.x * 0.4 + p.out[0] * 1.5, 0, vel.z * 0.4 + p.out[1] * 1.5),
        });
      });
      for (const c of last) {
        const col = columns[c];
        props.push(fixed(col.x, storey * storeyHeight + (storeyHeight - SLAB) / 2 - 0.2, col.z, col.bx / 2, (storeyHeight - SLAB) / 2 - 0.2, col.bz / 2));
      }
      for (let k = 0; k < 26; k++) dust.puff(rand() * width, Math.max(0.6, ceilingStart.elements[13] - 2.4 + rand() * 1.6), rand() < 0.5 ? -0.4 : depth + 0.4, 1, 2.4, rand);
    };

    const lower = new THREE.Vector3(), upper = new THREE.Vector3(), lidPoint = new THREE.Vector3(), move = new THREE.Matrix4();

    /** Lean and squash the failing storey between its two slabs, and break each piece when it has had enough. */
    const crumple = () => {
      const block = blocks[blocks.length - 1];
      if (!block || !crumpling.length) return;
      const t = block.body.translation(), r = block.body.rotation();
      move.compose(P.set(t.x, t.y, t.z), Q.set(r.x, r.y, r.z, r.w), S.set(1, 1, 1)).multiply(M.copy(ceilingStart).invert());
      crumpling = crumpling.filter((c) => {
        const p = parts[c.i], e = c.start.elements;
        lidPoint.set(e[12], e[13] + c.room, e[14]).applyMatrix4(move);
        const lid = lidPoint.y;
        if (!c.squash) {
          if (lid > e[13] + c.top + 0.05) return true;
          shatter(c.i, c.shove, true, lid);
          return false;
        }
        const from = Math.max(0, p.y - p.sy / 2) / storeyHeight, to = Math.min(1, (p.y + p.sy / 2) / storeyHeight);
        const at = (v: THREE.Vector3, k: number, share: number) => {
          v.set(e[12] + e[4] * k, e[13] + e[5] * k, e[14] + e[6] * k);
          lidPoint.copy(v).applyMatrix4(move);
          return v.lerp(lidPoint, share);
        };
        at(lower, -0.5, from);
        at(upper, 0.5, to);
        const up = upper.sub(lower), height = up.length() / Math.hypot(e[4], e[5], e[6]);
        const m = matrix[c.i].copy(c.start), q = m.elements;
        q[4] = up.x; q[5] = up.y; q[6] = up.z;
        // Outside walls bulge outwards as they are squeezed.
        const bulge = p.kind === KIND.column ? 0 : (1 - Math.min(1, height)) * 0.9;
        q[12] = lower.x + up.x / 2 + p.out[0] * bulge; q[13] = lower.y + up.y / 2; q[14] = lower.z + up.z / 2 + p.out[1] * bulge;
        const squeezed = 1 - (p.sy / storeyHeight > 0.6 ? 1 : 0.9) * (1 - Math.min(1, up.y / Math.max(e[5], 0.01)));
        if (p.kind === KIND.wall || p.kind === KIND.column) info(c.i, Math.min(1, 0.7 + (1 - squeezed) * 1.5));
        if (squeezed > c.breakAt && height < 1.35) {
          place(c.i, m);
          return true;
        }
        shatter(c.i, c.shove, true, lid);
        return false;
      });
    };

    /** The next storey is going: whatever still stands in the last one breaks now. */
    const finishCrumpling = () => {
      const rest = crumpling;
      crumpling = [];
      for (const c of rest) shatter(c.i, c.shove, true, c.start.elements[13]);
    };

    const collapse = () => {
      const c = result.collapse!;
      for (let s = c.storey + 1; s <= n; s++) if (floorsUp[s]) drop(floorsUp[s]);
      const f = frames.count - 1, m = (f * n + c.storey) * 3, before = (Math.max(0, f - 4) * n + c.storey) * 3;
      const dt = frames.dt * 4;
      const vel = new THREE.Vector3((frames.move[m] - frames.move[before]) / dt, -0.4, (frames.move[m + 1] - frames.move[before + 1]) / dt).clampLength(0, 1.6);
      // Lean towards the side whose columns went first.
      let lx = 0, lz = 0;
      c.order.slice(0, 5).forEach((k) => {
        lx += columns[k].x - width / 2;
        lz += columns[k].z - depth / 2;
      });
      const spin = new THREE.Vector3(lz, 0, -lx).multiplyScalar(0.005);
      crush(c.storey, vel);
      makeBlock(c.storey + 1, vel, spin);
      stage = 1;
    };

    /** The jolt of the landing, as the calculation worked it out: walls, roof items and cracked slabs. */
    const land = (block: Block) => {
      const jolt = result.landing!;
      wreck = Math.max(wreck, 3);
      budget = SPARE;
      for (const { i } of block.parts) {
        const p = parts[i];
        if (p.kind === KIND.wall && !p.parapet) info(i, Math.min(0.85, 0.75 - (p.storey - block.low) * 0.09 + rand() * 0.12));
        if (p.kind === KIND.slab) info(i, jolt.slab[p.storey + 1]);
      }
      for (const w of jolt.walls) breakWall(w.storey, w.id, 1.2, true);
      if (jolt.head) breakRoof("head", true);
      else if (jolt.tank) breakRoof("tank", true);
      if (jolt.parapet) breakRoof("parapet", true);
      if (!result.crushed.includes(n - 1)) return;
      // Every floor under the roof is gone, so the roof slab itself breaks over the heap.
      finishCrumpling();
      breakRoof("head", true);
      breakRoof("parapet", true);
      for (const { i } of block.parts) shatter(i, new THREE.Vector3(0, -0.3, 0), true);
      drop(block.body);
      blocks.length = 0;
      over = true;
    };

    const follow = () => {
      if (over) return;
      const list = result.crushed;
      if (stage > 0 && props.length && collapsedAt > 0.3) {
        props.forEach(drop);
        props.length = 0;
      }
      const block = blocks[blocks.length - 1];
      if (block && !landed && stage >= list.length && collapsedAt - stageTime > 0.5 && block.body.linvel().y > -1) {
        landed = true;
        land(block);
        if (over) return;
      }
      if (block && landed && stage >= list.length && collapsedAt - stageTime > 1.8) {
        // Crushed concrete grinds to a halt; without this the block would creep on the loose rubble.
        block.body.setLinearDamping(6);
        block.body.setAngularDamping(8);
        const v = block.body.linvel(), w = block.body.angvel();
        const still = Math.hypot(v.x, v.y, v.z) < 0.4 && Math.hypot(w.x, w.y, w.z) < 0.12;
        if (still && collapsedAt - stageTime > 2.5) block.body.setBodyType(rapier.RigidBodyType.Fixed, true);
      }
      if (!block || stage >= list.length || stage === 0) return;
      const v = block.body.linvel();
      block.fast = Math.min(block.fast, v.y);
      const hit = block.fast < -2.5 && v.y > block.fast * 0.45;
      if (collapsedAt - stageTime < 0.35 || !(hit || collapsedAt - stageTime > 1.6)) return;
      // The storey now at the bottom cannot take the blow either.
      stageTime = collapsedAt;
      const speed = new THREE.Vector3(v.x * 0.7, Math.max(block.fast * 0.35, -3), v.z * 0.7);
      const w = block.body.angvel();
      const spin = new THREE.Vector3(w.x, w.y, w.z);
      block.parts.forEach(({ i }) => (held[i] = -1));
      drop(block.body);
      block.parts = [];
      const storey = list[stage];
      if (floorsUp[storey + 1]) drop(floorsUp[storey + 1]);
      crush(storey, speed);
      // Floors caught between two crushed storeys crack into plates on the rubble underneath.
      const lowest = Math.min(...list.slice(0, stage));
      if (storey > lowest) parts.forEach((p, i) => {
        if (p.storey < storey && p.storey >= lowest && p.ceiling) shatter(i, new THREE.Vector3(v.x * 0.2, -0.5, v.z * 0.2), true);
      });
      makeBlock(storey + 1, speed, spin);
      stage++;
    };

    const event = (e: FailureEvent, animate: boolean) => {
      if (e.kind === "wall") breakWall(e.storey, e.id, e.thrown ? 2.4 : 1.6, animate);
      else if (e.kind === "parapet" || e.kind === "head" || e.kind === "tank") breakRoof(e.kind, animate);
      else if (e.kind === "collapse" && animate) {
        collapsedAt = 0;
        collapse();
      }
    };

    /** Bend the standing building to match the calculated movement. */
    const pose = (t: number) => {
      const f = Math.min(frames.count - 1, Math.max(0, Math.floor(t / frames.dt)));
      const level = (l: number, k: number) => (l <= 0 ? 0 : frames.move[(f * n + l - 1) * 3 + k] * ex);
      parts.forEach((p, i) => {
        if (gone[i] || held[i] >= 0) return;
        const s = p.storey, h = Math.min(1, Math.max(0, p.y / storeyHeight));
        const lo = Math.min(s, n), hi = Math.min(s + 1, n);
        const tb = level(lo, 2), tt = level(hi, 2);
        const twist = tb + (tt - tb) * h;
        const rx = p.x - width / 2, rz = p.z - depth / 2;
        const bx = level(lo, 0) + tb * rz, bz = level(lo, 1) - tb * rx;
        const ax = level(hi, 0) + tt * rz - bx, az = level(hi, 1) - tt * rx - bz;
        const cs = Math.cos(twist), sn = Math.sin(twist);
        const lean = p.ceiling ? 0 : 1 / storeyHeight;
        matrix[i].set(
          cs * p.sx, ax * lean * p.sy, sn * p.sz, p.x + bx + ax * (p.ceiling ? 1 : h),
          0, p.sy, 0, s * storeyHeight + p.y,
          -sn * p.sx, az * lean * p.sy, cs * p.sz, p.z + bz + az * (p.ceiling ? 1 : h),
          0, 0, 0, 1,
        );
        place(i, matrix[i]);
        if (p.column >= 0) info(i, t <= 0 ? 0 : frames.column[(f * n + s) * columns.length + p.column]);
        else if (p.wall >= 0 && p.kind === KIND.wall) info(i, t <= 0 ? 0 : frames.wall[f * frames.wallCount + frames.wallOffset[s] + p.wall]);
      });
    };

    const flush = () => {
      for (const m of [model.box, model.tube]) {
        m.instanceMatrix.needsUpdate = true;
        m.geometry.attributes.aInfo.needsUpdate = true;
      }
    };

    const start = useSim.getState().time;
    pose(start);
    while (nextEvent < result.events.length && result.events[nextEvent].t < start) event(result.events[nextEvent++], false);
    flush();
    dust.clear();

    return {
      advance(dt: number, time: number) {
        const next = time + dt;
        while (nextEvent < result.events.length && result.events[nextEvent].t <= next) event(result.events[nextEvent++], true);
        if (collapsedAt < 0 || held.some((h) => h < 0)) pose(next);
        acc = Math.min(acc + dt, 0.05);
        while (acc >= 1 / 90) {
          acc -= 1 / 90;
          if (loose.length || blocks.length) {
            world.timestep = 1 / 90;
            world.step();
          }
          if (collapsedAt >= 0) {
            collapsedAt += 1 / 90;
            crumple();
            follow();
          }
        }
        for (const b of blocks) {
          if (!b.parts.length) continue;
          const t = b.body.translation(), r = b.body.rotation();
          M.compose(P.set(t.x, t.y, t.z), Q.set(r.x, r.y, r.z, r.w), S.set(1, 1, 1));
          for (const { i, local } of b.parts) {
            if (gone[i]) continue;
            matrix[i].multiplyMatrices(M, local);
            place(i, matrix[i]);
          }
        }
        for (const l of loose) {
          const t = l.body.translation(), r = l.body.rotation();
          M.compose(P.set(t.x, t.y, t.z), Q.set(r.x, r.y, r.z, r.w), l.size);
          l.slot.mesh.setMatrixAt(l.slot.index, M);
        }
        flush();
        const total = result.frames!.ground.length * result.frames!.dt;
        const end = result.collapse ? Math.max(total, result.collapse.t + FALL_TIME) : total;
        return { time: next, finished: next >= end };
      },
      where: () => blocks[blocks.length - 1]?.body.translation(),
      dispose() {
        world.free();
      },
    };
  }

  useEffect(() => {
    const s = create();
    sim.current = s;
    return () => {
      s.dispose();
      if (sim.current === s) sim.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, rebuild, rapier]);

  useFrame((_, delta) => {
    const s = useSim.getState();
    const dt = Math.min(delta, 0.05);
    const ease = 1 - Math.exp(-dt * 7);
    const cut = s.view === "rooms" ? s.floor * storeyHeight + 1.25 : (result.config.floors + 2) * storeyHeight;
    uniforms.uCut.value += (cut - uniforms.uCut.value) * ease;
    uniforms.uXray.value += ((s.view === "strain" ? 1 : 0) - uniforms.uXray.value) * ease;
    uniforms.uStrain.value += ((s.view === "strain" ? 1 : 0) - uniforms.uStrain.value) * ease;
    if ("kaponTest" in window) Object.assign(window, { kaponWhere: sim.current?.where });
    if (s.playing && sim.current) {
      const r = sim.current.advance(dt * s.speed, s.time);
      useSim.setState(r.finished ? { time: r.time, playing: false } : { time: r.time });
    }
    dust.step(s.playing ? dt * s.speed : 0);
  });

  return (
    <>
      <primitive object={model.box} />
      <primitive object={model.tube} />
    </>
  );
}
