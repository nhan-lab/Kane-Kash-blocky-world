/// <reference types="vite/client" />

export {};

declare global {
  interface Window {
    __blocky?: {
      get: () => {
        mode: string;
        run: number;
        overlay: string;
        save: unknown;
        runtime: unknown;
      };
    };
  }
}
