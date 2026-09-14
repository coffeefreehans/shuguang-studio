export type DeploymentMode = "community" | "cloud";

export const DEPLOYMENT_MODE: DeploymentMode =
  (import.meta.env.VITE_DEPLOYMENT_MODE as DeploymentMode) || "community";

export const BILLING_ENABLED = DEPLOYMENT_MODE === "cloud";

export const USER_PROVIDED_AI_KEY =
  import.meta.env.VITE_USER_PROVIDED_AI_KEY === "true";

export const CLOUD_API_BASE = import.meta.env.VITE_CLOUD_API_BASE || "";
