// Containers for the 3D preview: which shapes exist, which colours make
// sense on each, and how each colour's surface looks.

export type ContainerShape = "bottle" | "jar" | "box";
export type ContainerColor = "amber" | "clear" | "white" | "black" | "kraft";

export interface Container {
  shape: ContainerShape;
  color: ContainerColor;
}

export const CONTAINER_SHAPES: readonly {
  id: ContainerShape;
  label: string;
}[] = [
  { id: "bottle", label: "Botella" },
  { id: "jar", label: "Frasco" },
  { id: "box", label: "Caja" },
];

/** Surface props for a three.js MeshPhysicalMaterial. */
export interface ContainerSurface {
  color: string;
  roughness: number;
  metalness: number;
  transmission: number;
  thickness: number;
  clearcoat: number;
}

const glass = { metalness: 0, clearcoat: 0, thickness: 0.5 };
const plastic = { metalness: 0, transmission: 0, thickness: 0 };

export const CONTAINER_COLORS: Record<
  ContainerColor,
  { label: string; swatch: string; surface: ContainerSurface }
> = {
  amber: {
    label: "Ámbar",
    swatch: "#8a4b1f",
    surface: { ...glass, color: "#8a4b1f", roughness: 0.15, transmission: 0.6 },
  },
  clear: {
    label: "Transparente",
    swatch: "#dfe9e6",
    surface: {
      ...glass,
      color: "#eef5f3",
      roughness: 0.05,
      transmission: 0.95,
    },
  },
  white: {
    label: "Blanco",
    swatch: "#f4f2ee",
    surface: { ...plastic, color: "#f4f2ee", roughness: 0.45, clearcoat: 0.3 },
  },
  black: {
    label: "Negro",
    swatch: "#1b1b1c",
    surface: { ...plastic, color: "#1b1b1c", roughness: 0.35, clearcoat: 0.4 },
  },
  kraft: {
    label: "Kraft",
    swatch: "#b08556",
    surface: { ...plastic, color: "#b08556", roughness: 0.95, clearcoat: 0 },
  },
};

/** The jar's screw lid: dark brushed metal, whatever the jar colour. */
export const JAR_LID_SURFACE: ContainerSurface = {
  color: "#3a3a3a",
  roughness: 0.35,
  metalness: 0.7,
  transmission: 0,
  thickness: 0,
  clearcoat: 0,
};

/** Colours offered per shape; the first is the default. */
export const COLORS_FOR: Record<ContainerShape, readonly ContainerColor[]> = {
  bottle: ["amber", "clear", "white", "black"],
  jar: ["amber", "clear", "white", "black"],
  box: ["kraft", "white", "black"],
};

export const DEFAULT_CONTAINER: Container = { shape: "bottle", color: "amber" };

/** Switches shape, keeping the colour when the new shape offers it. */
export function withShape(
  container: Container,
  shape: ContainerShape,
): Container {
  const colors = COLORS_FOR[shape];
  return {
    shape,
    color: colors.includes(container.color) ? container.color : colors[0],
  };
}
