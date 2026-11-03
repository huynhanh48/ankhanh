import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().max(65535).default(3000),
  HOST: z.string().default("0.0.0.0"),
  DATABASE_URL: z.string().url(),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  CORS_ORIGIN: z.string().default("http://localhost:5173,http://127.0.0.1:5173"),
  PUBLIC_TRACKING_BASE_URL: z.string().url().default("http://localhost:5173/track"),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  /** Optional: latest GPS position + sharing session live in Redis when this is configured. */
  REDIS_URL: z.string().url().optional(),
  /** OSRM-compatible routing server used to draw the planned road route of a trip. */
  ROUTING_API_URL: z.string().url().default("https://router.project-osrm.org"),
  /** A slow routing provider must never delay the map: the request is aborted after this. */
  ROUTING_TIMEOUT_MS: z.coerce.number().int().positive().max(30_000).default(4_000),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid environment: ${parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join(", ")}`);
}
export const env = parsed.data;

if (env.NODE_ENV === "production") {
  const secretValues = [env.JWT_ACCESS_SECRET, env.JWT_REFRESH_SECRET];
  if (secretValues.some((value) => /replace-with|change-me|example/i.test(value))) {
    throw new Error("Production JWT secrets must be replaced with high-entropy values.");
  }
  if (env.CORS_ORIGIN.split(",").some((origin) => origin.trim() === "*")) {
    throw new Error("CORS_ORIGIN cannot be '*' in production when credentials are enabled.");
  }
}

export type Env = typeof env;
