import { defineConfig } from "wxt";

const apiBase =
  process.env.WXT_API_BASE?.replace(/\/$/, "") || "http://127.0.0.1:8000";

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
  manifest: {
    name: "TNReady",
    description:
      "TN visa eligibility checker for Canadian tech professionals — works on any company job posting.",
    homepage_url: "https://github.com/vikraammravi/TNReady",
    permissions: ["storage", "activeTab", "scripting"],
    host_permissions: [
      // Any job page the user opens.
      "https://*/*",
      "http://*/*",
      // API host from WXT_API_BASE (dev localhost or prod Render URL).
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
  },
});
