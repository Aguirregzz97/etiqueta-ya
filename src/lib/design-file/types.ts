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
      pageCount?: number;
    }
  | {
      kind: "placeholder";
      fileName: string;
      format: DesignFormat;
      reason: PlaceholderReason;
    };
