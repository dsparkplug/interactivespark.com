import type { CSSProperties } from "react";

// React's style type has no entries for CSS custom properties, so this adds any "--" name to it.
export type CustomProperties = CSSProperties & { [name: `--${string}`]: string | number };
