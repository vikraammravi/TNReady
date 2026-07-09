import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  dev: {
    server: {
      port: 3000,
    },
  },
  manifest: {
    name: "TNReady",
    description: "TN visa eligibility checker for Canadian tech professionals.",
    permissions: ["storage", "activeTab", "scripting"],
    host_permissions: [
      "https://www.linkedin.com/*",
      "http://127.0.0.1:8000/*",
    ],
    action: {
      default_title: "TNReady",
    },
  },
});
