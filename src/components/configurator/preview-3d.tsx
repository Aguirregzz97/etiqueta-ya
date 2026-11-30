"use client";

import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useState } from "react";
import * as THREE from "three";
import { labelSurface } from "@/lib/configurator/label-surface";
import type { BackdropId, LabelConfig } from "@/lib/configurator/types";
import type { DesignAsset } from "@/lib/design-file/types";
import { ChoiceGroup } from "./choice-group";
import { renderLabelTexture } from "./label-texture";

type SceneId = "bottle" | "roll";

const BOTTLE_LOOKS: Record<
  BackdropId,
  { color: string; transmission: number }
> = {
  glass: { color: "#dfeef0", transmission: 0.9 },
  amber: { color: "#8a4b1f", transmission: 0.6 },
  dark: { color: "#23272b", transmission: 0 },
};

interface SceneProps {
  config: LabelConfig;
  texture: THREE.Texture;
}

function LabelMaterial({ config, texture }: SceneProps) {
  return (
    <meshPhysicalMaterial
      map={texture}
      side={THREE.DoubleSide}
      {...labelSurface(config)}
    />
  );
}

function BottleScene({ config, texture }: SceneProps) {
  const height = config.heightIn + 2.5;
  const r = Math.max(config.widthIn / (2 * Math.PI * 0.7), height * 0.25);
  const theta = config.widthIn / (r * 1.01);
  const scale = 4.6 / Math.max(height + 1.2, r * 2);
  const bottle =
    BOTTLE_LOOKS[config.material === "bopp-clear" ? config.backdrop : "amber"];

  return (
    <group scale={scale} position={[0, -0.3, 0]}>
      <mesh>
        <cylinderGeometry args={[r, r, height, 64]} />
        <meshPhysicalMaterial
          color={bottle.color}
          roughness={0.15}
          transmission={bottle.transmission}
          thickness={0.5}
        />
      </mesh>
      <mesh position={[0, height / 2 + 0.6, 0]}>
        <cylinderGeometry args={[r * 0.35, r * 0.6, 1.2, 48]} />
        <meshPhysicalMaterial
          color={bottle.color}
          roughness={0.15}
          transmission={bottle.transmission}
          thickness={0.5}
        />
      </mesh>
      <mesh>
        <cylinderGeometry
          args={[
            r * 1.01,
            r * 1.01,
            config.heightIn,
            96,
            1,
            true,
            -theta / 2,
            theta,
          ]}
        />
        <LabelMaterial config={config} texture={texture} />
      </mesh>
    </group>
  );
}

function RollScene({ config, texture }: SceneProps) {
  const gap = 0.125;
  const rollR = 2.2;
  const coreR = 1.5;
  const rollWidth = config.widthIn + 0.25;
  const stripLength = 3 * (config.heightIn + gap);
  const scale = 5.8 / Math.max(rollWidth, rollR * 2 + stripLength);

  return (
    <group scale={scale} position={[0, 1.3, -2.4]} rotation={[0.5, -0.4, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[rollR, rollR, rollWidth, 64]} />
        <meshStandardMaterial color="#f4f1e8" roughness={0.8} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[coreR, coreR, rollWidth + 0.02, 48]} />
        <meshStandardMaterial color="#a07a4f" roughness={0.9} />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -rollR, stripLength / 2]}
      >
        <planeGeometry args={[rollWidth, stripLength]} />
        <meshStandardMaterial
          color="#f4f1e8"
          roughness={0.8}
          side={THREE.DoubleSide}
        />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[
            0,
            -rollR + 0.01,
            gap / 2 + config.heightIn / 2 + i * (config.heightIn + gap),
          ]}
        >
          <planeGeometry args={[config.widthIn, config.heightIn]} />
          <LabelMaterial config={config} texture={texture} />
        </mesh>
      ))}
    </group>
  );
}

interface Preview3DProps {
  config: LabelConfig;
  asset: DesignAsset | null;
}

export default function Preview3D({ config, asset }: Preview3DProps) {
  const [scene, setScene] = useState<SceneId>("bottle");
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let created: THREE.CanvasTexture | null = null;
    renderLabelTexture(config, asset)
      .then((canvas) => {
        if (cancelled) return;
        created = new THREE.CanvasTexture(canvas);
        created.colorSpace = THREE.SRGBColorSpace;
        created.anisotropy = 8;
        setTexture(created);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      created?.dispose();
    };
  }, [config, asset]);

  return (
    <div className="space-y-3">
      <ChoiceGroup
        title="Ver como"
        options={[
          { id: "bottle" as const, label: "Botella" },
          { id: "roll" as const, label: "Rollo" },
        ]}
        value={scene}
        onChange={setScene}
      />
      <div className="bg-muted h-[420px] w-full overflow-hidden rounded-lg">
        {failed ? (
          <p className="text-muted-foreground p-8 text-center text-sm">
            No se pudo cargar la vista 3D.
          </p>
        ) : (
          <Canvas camera={{ position: [0, 1.5, 9], fov: 35 }} dpr={[1, 2]}>
            <ambientLight intensity={0.4} />
            <directionalLight position={[5, 5, 5]} intensity={1.2} />
            <Environment resolution={256}>
              <Lightformer
                intensity={2}
                position={[0, 1, 6]}
                scale={[10, 6, 1]}
              />
              <Lightformer
                intensity={2}
                position={[0, 5, -5]}
                scale={[10, 5, 1]}
              />
              <Lightformer
                intensity={1}
                position={[-5, 1, 1]}
                rotation-y={Math.PI / 2}
                scale={[10, 2, 1]}
              />
              <Lightformer
                intensity={1}
                position={[5, 1, 1]}
                rotation-y={-Math.PI / 2}
                scale={[10, 2, 1]}
              />
            </Environment>
            {texture ? (
              scene === "bottle" ? (
                <BottleScene config={config} texture={texture} />
              ) : (
                <RollScene config={config} texture={texture} />
              )
            ) : null}
            <OrbitControls
              enablePan={false}
              autoRotate={scene === "bottle"}
              autoRotateSpeed={1.5}
              minDistance={4}
              maxDistance={16}
            />
          </Canvas>
        )}
      </div>
    </div>
  );
}
