interface ImportMetaEnv {
  readonly VITE_FACILITATOR_URL?: string;
  readonly VITE_RELAYER_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
