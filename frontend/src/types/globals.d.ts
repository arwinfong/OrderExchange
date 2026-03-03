// src/types/globals.d.ts
import { ExternalProvider } from "@ethersproject/providers";

declare global {
  interface Window {
    ethereum?: ExternalProvider; // Use ExternalProvider or a more specific type
  }
}

// Required for the file to be treated as a module, not just a script
export {};
