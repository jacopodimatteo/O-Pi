import type { OpiBridge } from "../preload/index.js";

declare global {
  interface Window {
    opi: OpiBridge;
  }
}

export {};
