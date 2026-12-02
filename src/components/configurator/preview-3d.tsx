"use client";

import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  COLORS_FOR,
  CONTAINER_COLORS,
  CONTAINER_SHAPES,
  JAR_LID_SURFACE,
  withShape,
  type Container,
  type ContainerSurface,
} from "@/lib/configurator/containers";
import { labelSurface } from "@/lib/configurator/label-surface";
import type { LabelConfig } from "@/lib/configurator/types";
import type { DesignAsset } from "@/lib/design-file/types";
import { cn } from "@/lib/utils";
import { ChoiceGroup } from "./choice-group";
import { renderLabelTexture } from "./label-texture";

/** Each scene is scaled so its largest dimension fits the camera frame. */
const FIT = { bottle: 4.6, jar: 3.4, box: 3.2 };

interface SceneProps {
  config: LabelConfig;
  texture: THREE.Texture;
  surface: ContainerSurface;
}

function LabelMaterial({
  config,
  texture,
}: Pick<SceneProps, "config" | "texture">) {
  return (
    <meshPhysicalMaterial
      map={texture}
      // Front only: a real label's back is plain, so clear glass must not
      // show the artwork mirrored from behind.
      side={THREE.FrontSide}
      {...labelSurface(config)}
    />
  );
}

function Surface({ surface }: { surface: ContainerSurface }) {
  return <meshPhysicalMaterial {...surface} />;
}

/** The label wrapped around a cylinder of radius r, centred at y = 0. */
function WrappedLabel({
  config,
  texture,
  r,
}: Pick<SceneProps, "config" | "texture"> & { r: number }) {
  const theta = Math.min(config.widthIn / (r * 1.01), Math.PI * 2);
  return (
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
  );
}

function BottleScene({ config, texture, surface }: SceneProps) {
  const height = config.heightIn + 2.5;
  const r = Math.max(config.widthIn / (2 * Math.PI * 0.7), height * 0.25);
  const scale = FIT.bottle / Math.max(height + 1.2, r * 2);

  return (
    <group scale={scale} position={[0, -0.3, 0]}>
      <mesh>
        <cylinderGeometry args={[r, r, height, 64]} />
        <Surface surface={surface} />
      </mesh>
      <mesh position={[0, height / 2 + 0.6, 0]}>
        <cylinderGeometry args={[r * 0.35, r * 0.6, 1.2, 48]} />
        <Surface surface={surface} />
      </mesh>
      <WrappedLabel config={config} texture={texture} r={r} />
    </group>
  );
}

/** A short, wide jar with a screw lid. */
function JarScene({ config, texture, surface }: SceneProps) {
  const height = config.heightIn + 1;
  const r = Math.max(config.widthIn / (2 * Math.PI * 0.75), height * 0.6);
  const lidH = Math.max(0.5, height * 0.18);
  const scale = FIT.jar / Math.max(height + lidH, r * 2);

  return (
    <group scale={scale} position={[0, -0.4, 0]}>
      <mesh>
        <cylinderGeometry args={[r, r, height, 64]} />
        <Surface surface={surface} />
      </mesh>
      <mesh position={[0, height / 2 + lidH / 2, 0]}>
        <cylinderGeometry args={[r * 1.03, r * 1.03, lidH, 64]} />
        <Surface surface={JAR_LID_SURFACE} />
      </mesh>
      <WrappedLabel config={config} texture={texture} r={r} />
    </group>
  );
}

/** A box with the label flat on its front face. */
function BoxScene({ config, texture, surface }: SceneProps) {
  const w = config.widthIn + 1;
  const h = config.heightIn + 1.2;
  const d = Math.max(1.5, w * 0.6);
  const scale = FIT.box / Math.max(w, h, d);

  return (
    <group scale={scale} position={[0, -0.2, 0]} rotation={[0.1, -0.5, 0]}>
      <mesh>
        <boxGeometry args={[w, h, d]} />
        <Surface surface={surface} />
      </mesh>
      <mesh position={[0, 0, d / 2 + 0.005]}>
        <planeGeometry args={[config.widthIn, config.heightIn]} />
        <LabelMaterial config={config} texture={texture} />
      </mesh>
    </group>
  );
}

const SCENES = { bottle: BottleScene, jar: JarScene, box: BoxScene };

interface Preview3DProps {
  config: LabelConfig;
  asset: DesignAsset | null;
  container: Container;
  onContainerChange: (container: Container) => void;
}

export default function Preview3D({
  config,
  asset,
  container,
  onContainerChange,
}: Preview3DProps) {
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

  const Scene = SCENES[container.shape];
  const surface = CONTAINER_COLORS[container.color].surface;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <ChoiceGroup
          title="Envase"
          options={CONTAINER_SHAPES}
          value={container.shape}
          onChange={(next) => onContainerChange(withShape(container, next))}
        />
        <fieldset className="space-y-2">
          <legend className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
            Color
          </legend>
          <div className="flex flex-wrap gap-2">
            {COLORS_FOR[container.shape].map((id) => {
              const { label, swatch } = CONTAINER_COLORS[id];
              const selected = id === container.color;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onContainerChange({ ...container, color: id })}
                  className={cn(
                    "hover:bg-muted flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm transition-colors",
                    selected && "border-foreground bg-muted",
                  )}
                >
                  <span
                    aria-hidden
                    className="size-5 rounded-full border border-black/15"
                    style={{ background: swatch }}
                  />
                  {label}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>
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
              {/* Overhead softbox: lets gloss vs matte laminate read on top faces */}
              <Lightformer
                intensity={4}
                position={[0, 8, 0.5]}
                rotation-x={Math.PI / 2}
                scale={[14, 1.2, 1]}
              />
            </Environment>
            {texture ? (
              <Scene config={config} texture={texture} surface={surface} />
            ) : null}
            <OrbitControls
              enablePan={false}
              // The box's label is on one face only; spinning would hide it.
              autoRotate={container.shape !== "box"}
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
