"use client";
import { CameraControls, CameraControlsImpl } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, N8AO, ToneMapping } from "@react-three/postprocessing";
import { Physics } from "@react-three/rapier";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { BAND_COLOR } from "@/lib/colors";
import { roomRisks } from "@/lib/risk";
import { useSim } from "@/lib/store";
import { useText } from "@/lib/text";
import Building from "./Building";
import Dust from "./Dust";
import Surroundings, { SKY } from "./Surroundings";

export default function Scene() {
  const result = useSim((s) => s.result);
  const plan = useSim((s) => s.config.plan);
  const start = useSim((s) => s.start), view = useSim((s) => s.view);
  const t = useText();
  const [plain, setPlain] = useState(true);
  useEffect(() => {
    start();
    setPlain(matchMedia("(pointer: coarse)").matches || "kaponTest" in window);
  }, [start]);
  // Automated tests drive the frames themselves.
  const [tested] = useState(() => "kaponTest" in window);
  return (
    <Canvas
      frameloop={tested ? "never" : "always"}
      onCreated={(state) => {
        if (tested) Object.assign(window, { kapon: { state, sim: useSim } });
      }}
      shadows="percentage"
      fallback={<p className="loading">{t.noModel}</p>}
      dpr={[1, plain ? 1.5 : 2]}
      camera={{ fov: 30, near: 1, far: 260, position: [-22, 15, -36] }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.12 }}
      aria-label={t.modelLabel}
    >
      {/* With post-processing the sky is tone mapped too, so it starts brighter to end up the same mint. */}
      <color attach="background" args={[plain || view === "strain" ? SKY : "#b0f2cf"]} />
      <fog attach="fog" args={[SKY, 66, 135]} />
      <Light width={plan.width} depth={plan.depth} />
      <Surroundings width={plan.width} depth={plan.depth} />
      <Suspense fallback={null}>
        <Physics paused>{result && <Building result={result} />}</Physics>
      </Suspense>
      <Dust />
      <RoomColours />
      <Rig />
      {!plain && view !== "strain" && (
        <EffectComposer multisampling={4}>
          <N8AO aoRadius={1.4} intensity={2.2} distanceFalloff={1} color="#12302a" halfRes />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </Canvas>
  );
}

function Light({ width, depth }: { width: number; depth: number }) {
  const { gl, scene } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null!);
  useEffect(() => {
    sun.current.target.position.set(width / 2, 7, depth / 2);
    scene.add(sun.current.target);
  }, [scene, width, depth]);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.42;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return (
    <>
      <hemisphereLight args={["#eaf6ee", "#a88f78", 0.65]} />
      <directionalLight
        ref={sun} position={[-20, 38, -24]} intensity={3} color="#fff0d8" castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.05}
        shadow-camera-left={-26} shadow-camera-right={26} shadow-camera-top={26} shadow-camera-bottom={-20} shadow-camera-far={90}
      />
    </>
  );
}

/** In the room view, paint each room's floor with its risk colour. */
function RoomColours() {
  const view = useSim((s) => s.view), floor = useSim((s) => s.floor), odds = useSim((s) => s.odds), config = useSim((s) => s.config);
  const risks = useMemo(() => (odds?.ready ? roomRisks(config, odds, floor) : []), [odds, config, floor]);
  if (view !== "rooms" || floor === 0) return null;
  return (
    <group position={[0, floor * config.plan.storey + 0.03, 0]}>
      {risks.map(({ room, band, spot }) => (
        <group key={room.id}>
          <mesh rotation-x={-Math.PI / 2} position={[(room.x1 + room.x2) / 2, 0, (room.z1 + room.z2) / 2]} receiveShadow>
            <planeGeometry args={[room.x2 - room.x1, room.z2 - room.z1]} />
            <meshStandardMaterial color={BAND_COLOR[band]} roughness={0.9} />
          </mesh>
          {room.kind !== "stairs" && (
            <mesh rotation-x={-Math.PI / 2} position={[spot.x, 0.02, spot.z]}>
              <ringGeometry args={[0.2, 0.3, 28]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

function Rig() {
  const controls = useRef<CameraControls>(null!);
  const view = useSim((s) => s.view), floor = useSim((s) => s.floor), floors = useSim((s) => s.config.floors), plan = useSim((s) => s.config.plan);
  const { size } = useThree();
  const { camera } = useThree();
  const { width, depth, storey } = plan;
  const first = useRef(true);
  useEffect(() => {
    const c = controls.current;
    const wide = size.width > 1100;
    c.mouseButtons.wheel = CameraControlsImpl.ACTION.NONE;
    c.touches.one = CameraControlsImpl.ACTION.TOUCH_ROTATE;
    c.touches.two = CameraControlsImpl.ACTION.TOUCH_DOLLY;
    c.minDistance = 12;
    c.maxDistance = 120;
    c.maxPolarAngle = Math.PI / 2 - 0.03;
    const tall = floors * storey;
    // Narrow stages need more distance to fit the building's width.
    const fit = Math.max(1, 1.02 / Math.min(1.02, size.width / size.height));
    const mid = [width / 2, tall * 0.5, depth / 2] as const;
    const far = (30 * Math.max(1, (width + depth) / 25.2) + tall * 1.75) * fit * (wide ? 1 : 0.88);
    const go = !first.current;
    first.current = false;
    // Slide the picture left so the controls do not cover the building.
    c.setFocalOffset(wide ? (view === "rooms" ? -0.6 : -1.3) : 0, wide ? (view === "rooms" ? 1.6 : 2.6) : 0, 0, go);
    if (view === "rooms") {
      const reach = fit * Math.max(0.75, width / 14.4, depth / 12);
      const y = floor * storey;
      c.setLookAt(width / 2 - 5, y + 33 * reach, depth / 2 - 21 * reach, width / 2, y, depth / 2, go);
    } else c.setLookAt(mid[0] - far * 0.55, mid[1] + far * 0.2, mid[2] - far * 0.81, ...mid, go);
  }, [view, floor, floors, width, depth, storey, size.width, size.height]);
  useEffect(() => {
    const zoom = (e: Event) => controls.current?.dolly((e as CustomEvent<number>).detail, true);
    addEventListener("kapon-zoom", zoom);
    return () => removeEventListener("kapon-zoom", zoom);
  }, []);
  const calm = useMemo(() => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  // A little camera shake that follows the real ground signal.
  useFrame(() => {
    const s = useSim.getState();
    const f = s.result?.frames;
    if (!s.playing || !f || calm) return;
    const a = f.ground[Math.min(f.ground.length - 1, Math.floor(s.time / f.dt))] ?? 0;
    camera.position.y += a * 0.12;
    camera.position.x += a * 0.08;
  });
  return <CameraControls ref={controls} makeDefault smoothTime={0.55} />;
}
