/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DEPLOYMENT_MODE?: string;
  readonly VITE_USER_PROVIDED_AI_KEY?: string;
  readonly VITE_CLOUD_API_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
