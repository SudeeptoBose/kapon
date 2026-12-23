"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { random } from "@/lib/motion";

export const SKY = "#b9d3c3";

/** The plot, the road and pale neighbours fading into haze. */
export default function Surroundings({ width, depth }: { width: number; depth: number }) {
  const neighbours = useMemo(() => {
    const wide = Math.max(0, width - 14.4) / 2, deep = Math.max(0, depth - 10.8);
    const rand = random(11);
    const list: { p: [number, number, number]; s: [number, number, number] }[] = [];
    const box = (x: number, z: number, w: number, d: number, storeys: number) => list.push({ p: [x, (storeys * 3.05) / 2, z], s: [w, storeys * 3.05, d] });
    for (let i = -4; i <= 4; i++) {
      if (Math.abs(i) > 1) box(width / 2 + i * 18.5 + Math.sign(i) * wide, 6 + rand(), 12 + rand() * 3, 11, 3 + Math.floor(rand() * 4));
      box(width / 2 + i * 17 + 3, 27 + deep + rand() * 3, 12 + rand() * 3, 11, 4 + Math.floor(rand() * 5));
      box(width / 2 + i * 19 - 4, 46 + deep + rand() * 4, 14, 12, 5 + Math.floor(rand() * 6));
    }
    return list;
  }, [width, depth]);
  const bands = useMemo(() => {
    const g = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: "#8cc7aa", roughness: 1 }), 400);
    let k = 0;
    const m = new THREE.Matrix4();
    for (const { p, s } of neighbours)
      for (let y = 3.05; y <= s[1] + 0.1 && k < 400; y += 3.05)
        g.setMatrixAt(k++, m.compose(new THREE.Vector3(p[0], y, p[2]), new THREE.Quaternion(), new THREE.Vector3(s[0] + 0.7, 0.22, s[2] + 0.7)));
    g.count = k;
    return g;
  }, [neighbours]);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[width / 2, -0.03, depth / 2]} receiveShadow>
        <circleGeometry args={[160, 48]} />
        <meshStandardMaterial color="#a6d2ba" roughness={1} />
      </mesh>
      {/* Plot paving, footpath and road */}
      <mesh position={[width / 2, -0.01, depth / 2]} receiveShadow>
        <boxGeometry args={[width + 3, 0.04, depth + 3]} />
        <meshStandardMaterial color="#c9c3b2" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[width / 2, 0.0, -6.6]} receiveShadow>
        <planeGeometry args={[170, 6]} />
        <meshStandardMaterial color="#5f7f73" roughness={1} />
      </mesh>
      {neighbours.map((b, i) => (
        <mesh key={i} position={b.p} scale={b.s} receiveShadow>
          <boxGeometry />
          <meshStandardMaterial color="#a9dcc2" roughness={1} />
        </mesh>
      ))}
      <primitive object={bands} />
      {/* Boundary wall with a gateway */}
      {([
        [-1.5, depth / 2, 0.13, depth + 2.8], [width + 1.5, depth / 2, 0.13, depth + 2.8], [width / 2, depth + 1.4, width + 3, 0.13],
        [width * 0.145 - 1.5, -1.5, width * 0.29, 0.13], [width * 0.77 + 1.5, -1.5, width * 0.46, 0.13],
      ] as const).map(([x, z, w, d], i) => (
        <group key={i}>
          <mesh position={[x, 0.75, z]} castShadow receiveShadow>
            <boxGeometry args={[w, 1.5, d]} />
            <meshStandardMaterial color="#e6dfcd" roughness={1} />
          </mesh>
          <mesh position={[x, 1.54, z]} castShadow>
            <boxGeometry args={[w + 0.12, 0.1, d + 0.12]} />
            <meshStandardMaterial color="#b9482e" roughness={1} />
          </mesh>
        </group>
      ))}
      <Tree x={-13} z={-2.6} s={1.15} />
      <Tree x={width + 5} z={-2.7} s={1} />
      <Tree x={width + 12.6} z={-2.4} s={1.2} />
      <Pole x={-7.5} />
      <Pole x={width + 8.1} />
      <Wires from={-7.5} to={width + 8.1} />
    </group>
  );
}

function Tree({ x, z, s }: { x: number; z: number; s: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 1.6, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.2, 3.2, 8]} />
        <meshStandardMaterial color="#6b5138" roughness={1} />
      </mesh>
      {([[0, 4.2, 0, 1.6], [0.9, 3.6, 0.3, 1.1], [-0.9, 3.7, -0.2, 1.2], [0.1, 5.2, 0.2, 1.05]] as const).map(([a, b, c, r], i) => (
        <mesh key={i} position={[a, b, c]} castShadow receiveShadow>
          <icosahedronGeometry args={[r, 2]} />
          <meshStandardMaterial color={i % 2 ? "#46794c" : "#3b6b45"} roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

function Pole({ x }: { x: number }) {
  return (
    <group position={[x, 0, -2.9]}>
      <mesh position={[0, 4, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.16, 8, 10]} />
        <meshStandardMaterial color="#8d938c" roughness={1} />
      </mesh>
      <mesh position={[0, 7.3, 0]} castShadow>
        <boxGeometry args={[0.1, 0.1, 1.6]} />
        <meshStandardMaterial color="#55605a" />
      </mesh>
    </group>
  );
}

function Wires({ from, to }: { from: number; to: number }) {
  const tubes = useMemo(
    () => [-3.6, -3.2, -2.5, -2.2].map((z, i) => new THREE.TubeGeometry(
      new THREE.QuadraticBezierCurve3(new THREE.Vector3(from, 7.4, z), new THREE.Vector3((from + to) / 2, 5.4 - i * 0.25, z), new THREE.Vector3(to, 7.4, z)), 24, 0.022, 4)),
    [from, to],
  );
  return <>{tubes.map((g, i) => <mesh key={i} geometry={g}><meshBasicMaterial color="#33443c" /></mesh>)}</>;
}
