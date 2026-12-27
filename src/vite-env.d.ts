/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The preview's folder name, set only when building a branch preview. */
  readonly VITE_PREVIEW?: string;
}
