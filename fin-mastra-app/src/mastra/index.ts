import {
  registerMastraRunGuidanceCapabilities,
  withMastraRunGuidanceAuthority,
} from "@ag-ui/mastra/run-guidance";
import { Mastra } from "@mastra/core/mastra";
import { MastraCompositeStore } from "@mastra/core/storage";
import { DuckDBStore } from "@mastra/duckdb";
import { LibSQLStore } from "@mastra/libsql";
import {
  MastraPlatformExporter,
  MastraStorageExporter,
  Observability,
  SensitiveDataFilter,
} from "@mastra/observability";
import { agent } from "./agents/agent";
import { authorizeGuidance, runGuidanceEnabled } from "./run-guidance";
import { startScheduleTool, stopScheduleTool } from "./tools/schedule-tools";

const agentPath = "/api/agents/agent";
const capabilities = registerMastraRunGuidanceCapabilities("agent");
const guidanceSettings = {
  token: process.env.AG_UI_GUIDANCE_TOKEN?.trim(),
  restrictedIngress: process.env.AG_UI_TRUSTED_INGRESS === "true",
};

export const mastra = new Mastra({
  bundler: {
    externals: ["@duckdb/node-bindings"],
  },
  server: {
    // MASTRA_PORT, not PORT: the repo-root .env sets PORT=3001 for OpenBot's server, and
    // `just` (set dotenv-load) exports it into these processes — reading PORT would collide
    // with OpenBot on 3001.
    port: process.env.MASTRA_PORT
      ? parseInt(process.env.MASTRA_PORT, 10)
      : 4111,
    // 0.0.0.0, as agent-mastra does: on Linux/WSL2 the Docker container reaches the host via
    // the bridge address (host.docker.internal), so a loopback bind is unreachable (ECONNREFUSED).
    host: process.env.MASTRA_HOST || "0.0.0.0",
    middleware: [
      async (context, next) => {
        let path: string;
        try {
          path = decodeURIComponent(new URL(context.req.url).pathname).replace(
            /\/+$/,
            "",
          );
        } catch {
          return context.json({ error: "Invalid path" }, 400);
        }
        if (
          path !== capabilities.path &&
          path !== agentPath &&
          !path.startsWith(`${agentPath}/`)
        ) {
          return next();
        }
        const authority = authorizeGuidance(
          context.req.raw.headers.get("authorization"),
          guidanceSettings,
        );
        if (authority === "reject")
          return context.json({ error: "Unauthorized" }, 401);
        if (!runGuidanceEnabled) return next();
        // Mastra's validator also reads the raw body, so clone before reading.
        const body: { requestContext?: Record<string, unknown> } | undefined =
          context.req.method === "POST"
            ? await context.req.raw
                .clone()
                .json()
                .catch(() => undefined)
            : undefined;
        return withMastraRunGuidanceAuthority(
          authority === "trusted",
          next,
          body?.requestContext,
        );
      },
    ],
    apiRoutes: runGuidanceEnabled ? [capabilities] : [],
  },
  agents: { agent },
  tools: { startScheduleTool, stopScheduleTool },
  storage: new MastraCompositeStore({
    id: "composite-storage",
    default: new LibSQLStore({
      id: "mastra-storage",
      url: process.env.TURSO_DATABASE_URL || "file:./mastra.db",
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    }),
    domains: {
      observability: await new DuckDBStore().getStore("observability"),
    },
  }),
  observability: new Observability({
    configs: {
      default: {
        serviceName: "mastra",
        exporters: [new MastraStorageExporter(), new MastraPlatformExporter()],
        spanOutputProcessors: [new SensitiveDataFilter()],
      },
    },
  }),
});
