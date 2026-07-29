/**
 * Central API base URL.
 * In development: http://localhost:8000  (set VITE_API_URL in frontend/.env)
 * In production:  injected at build time by Railway as VITE_API_URL env var
 */
export const API_BASE = ((import.meta as any).env?.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "http://localhost:8000";
