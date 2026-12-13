// STAND-IN photographs: free Unsplash photos (Unsplash License: free to use,
// no attribution required) that show the kind of picture each spot needs
// until the shop has its own. Replace each file in public/photos/stand-in/
// with a photo of real EtiquetaYa labels (same name, or change `src`).
// None shows another business's brand. Shot list for the real ones: our
// labels on jars, bottles and candles on one plain surface, a sheet of
// labels beside them, window light, landscape.

export interface StandInPhoto {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** Where it came from, for replacing it. */
  source: string;
}

export const STAND_IN = {
  productos: {
    src: "/photos/stand-in/productos-frascos-miel.webp",
    alt: "Frascos de miel con etiquetas redondas y una hoja de etiquetas al lado",
    width: 1600,
    height: 898,
    source: "https://unsplash.com/photos/6WVnQsgkj1g",
  },
  hoja: {
    src: "/photos/stand-in/hoja-carpetas.webp",
    alt: "Carpetas de archivo con etiquetas de código de barras",
    width: 1600,
    height: 1067,
    source: "https://unsplash.com/photos/SiJt15u6Yw4",
  },
  uses: [
    {
      src: "/photos/stand-in/uso-miel.webp",
      alt: "Frascos de miel con etiqueta ovalada",
      width: 1600,
      height: 1060,
      source: "https://unsplash.com/photos/9HajXdvKpIk",
    },
    {
      src: "/photos/stand-in/uso-cosmeticos.webp",
      alt: "Botellas de cosméticos con etiqueta blanca",
      width: 1600,
      height: 1063,
      source: "https://unsplash.com/photos/P_usGJN8XgU",
    },
    {
      src: "/photos/stand-in/uso-frascos.webp",
      alt: "Frascos de despensa con etiquetas rectangulares impresas",
      width: 1600,
      height: 1282,
      source: "https://unsplash.com/photos/aIcw-jdp53s",
    },
  ],
} satisfies Record<string, StandInPhoto | StandInPhoto[]>;
