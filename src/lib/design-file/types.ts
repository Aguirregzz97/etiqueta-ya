export type DesignFormat = "pdf" | "ai" | "png" | "jpg" | "svg" | "cdr";

export type PlaceholderReason = "cdr" | "ai-no-pdf" | "unreadable";

export type DesignAsset =
  | {
      kind: "image";
      fileName: string;
      format: DesignFormat;
      src: string;
      widthPx: number;
      heightPx: number;
      physicalSizeIn?: { width: number; height: number };
      /** The file has no size (an SVG without width/height): widthPx and heightPx are a stand-in square. */
      sizeUnknown?: true;
      pageCount?: number;
    }
  | {
      kind: "placeholder";
      fileName: string;
      format: DesignFormat;
      reason: PlaceholderReason;
    };
