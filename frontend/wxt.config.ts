import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "wxt";

/** Read WXT_API_BASE from process env or `.env.[mode]` (config loads before Vite env inject). */
function resolveApiBase(mode: string): string {
  const fromEnv = process.env.WXT_API_BASE?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");

  const envPath = resolve(process.cwd(), `.env.${mode}`);
  if (existsSync(envPath)) {
    const match = readFileSync(envPath, "utf8").match(
      /^\s*WXT_API_BASE\s*=\s*(.+)\s*$/m,
    );
    if (match?.[1]) {
      return match[1].trim().replace(/^["']|["']$/g, "").replace(/\/$/, "");
    }
  }
  return "http://127.0.0.1:8000";
}

function apiHostPermission(base: string): string {
  try {
    const u = new URL(base);
    return `${u.protocol}//${u.host}/*`;
  } catch {
    return "http://127.0.0.1:8000/*";
  }
}

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  dev: {
    server: {
      // Bind + client URL must both be IPv4. Chrome often resolves "localhost"
      // to ::1, which misses a 127.0.0.1-only listener → HMR WebSocket fails.
      host: "127.0.0.1",
      origin: "http://127.0.0.1:3000",
      port: 3000,
    },
  },
  vite: () => ({
    // Vite 6+ WebSocket token check breaks WXT's custom HMR client in extensions.
    legacy: { skipWebSocketTokenCheck: true },
  }),
  manifest: ({ mode }) => {
    const apiBase = resolveApiBase(mode);
    return {
      name: "TNReady",
      description:
        "TN visa eligibility checker for Canadian tech professionals — works on any company job posting.",
      homepage_url: "https://github.com/vikraammravi/TNReady",
      permissions: ["storage", "activeTab", "scripting"],
      host_permissions: [
        // Any job page the user opens.
        "https://*/*",
        "http://*/*",
        // Explicit API host from WXT_API_BASE / .env.[mode].
        apiHostPermission(apiBase),
      ],
      icons: {
        16: "icon/16.png",
        32: "icon/32.png",
        48: "icon/48.png",
        128: "icon/128.png",
      },
      action: {
        default_title: "TNReady",
        default_icon: {
          16: "icon/16.png",
          32: "icon/32.png",
          48: "icon/48.png",
          128: "icon/128.png",
        },
      },
    };
  },
});
