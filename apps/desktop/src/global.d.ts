import type { PiDesktopApi } from "../contracts/ipc";
import type { OpiBridge } from "../electron/preload";

export {};

declare global {
  interface Window {
    piApp?: PiDesktopApi;
    opi?: OpiBridge;
  }
}
