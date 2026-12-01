"use client";

import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { SHEET_IN, type SheetLayout } from "@/lib/configurator/sheet-layout";
import { labelSurface } from "@/lib/configurator/label-surface";
import type { LabelConfig } from "@/lib/configurator/types";
import type { DesignAsset } from "@/lib/design-file/types";
import { ChoiceGroup } from "./choice-group";
import { renderLabelTexture } from "./label-texture";

type SceneId = "bottle" | "sheet";

const BOTTLE = { color: "#8a4b1f", transmission: 0.6 };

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

  return (
    <group scale={scale} position={[0, -0.3, 0]}>
      <mesh>
        <cylinderGeometry args={[r, r, height, 64]} />
        <meshPhysicalMaterial
          color={BOTTLE.color}
          roughness={0.15}
          transmission={BOTTLE.transmission}
          thickness={0.5}
        />
      </mesh>
      <mesh position={[0, height / 2 + 0.6, 0]}>
        <cylinderGeometry args={[r * 0.35, r * 0.6, 1.2, 48]} />
        <meshPhysicalMaterial
          color={BOTTLE.color}
          roughness={0.15}
          transmission={BOTTLE.transmission}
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

function SheetScene({
  config,
  texture,
  layout,
}: SceneProps & { layout: SheetLayout }) {
  const landscape = layout.orientation === "landscape";
  const sheetW = landscape ? SHEET_IN.height : SHEET_IN.width;
  const sheetH = landscape ? SHEET_IN.width : SHEET_IN.height;
  const ox = (sheetW - layout.area.width) / 2;
  const oy = (sheetH - layout.area.height) / 2;
  const scale = 5.2 / Math.max(sheetW, sheetH);

  return (
    <group scale={scale} rotation={[-0.9, 0, 0]}>
      <mesh>
        <planeGeometry args={[sheetW, sheetH]} />
        <meshStandardMaterial
          color="#f7f6f2"
          roughness={0.9}
          side={THREE.DoubleSide}
        />
      </mesh>
      {layout.placements.map((p, i) => (
        <mesh
          key={i}
          position={[
            ox + p.x + p.w / 2 - sheetW / 2,
            sheetH / 2 - (oy + p.y + p.h / 2),
            0.01,
          ]}
          rotation={[0, 0, p.rotated ? -Math.PI / 2 : 0]}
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
  layout: SheetLayout;
}

export default function Preview3D({ config, asset, layout }: Preview3DProps) {
  const [scene, setScene] = useState<SceneId>("bottle");
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  const [failed, setFailed] = useState(false);

  const { material, shape, widthIn, heightIn, marginIn } = config;
  useEffect(() => {
    let cancelled = false;
    renderLabelTexture({ material, shape, widthIn, heightIn, marginIn }, asset)
      .then((canvas) => {
        if (cancelled) return;
        const created = new THREE.CanvasTexture(canvas);
        created.colorSpace = THREE.SRGBColorSpace;
        created.anisotropy = 8;
        // The old texture stays on screen until this one replaces it.
        setTexture((old) => {
          old?.dispose();
          return created;
        });
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [material, shape, widthIn, heightIn, marginIn, asset]);

  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    textureRef.current = texture;
  }, [texture]);
  useEffect(() => () => textureRef.current?.dispose(), []);

  return (
    <div className="space-y-3">
      <ChoiceGroup
        title="Ver como"
        options={[
          { id: "bottle" as const, label: "Botella" },
          { id: "sheet" as const, label: "Planilla" },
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
              {/* Overhead softbox: the tilted sheet reflects straight up */}
              <Lightformer
                intensity={4}
                position={[0, 8, 0.5]}
                rotation-x={Math.PI / 2}
                scale={[14, 1.2, 1]}
              />
            </Environment>
            {texture ? (
              scene === "bottle" ? (
                <BottleScene config={config} texture={texture} />
              ) : (
                <SheetScene config={config} texture={texture} layout={layout} />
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
