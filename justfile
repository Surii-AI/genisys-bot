set dotenv-load := true
set shell := ["bash", "-eu", "-o", "pipefail", "-c"]

default:
    @just --list

# Start OpenBot (Compose + Vite :3010) and fin-mastra-app (:4111); Ctrl+C stops both.
dev:
    #!/usr/bin/env bash
    set -euo pipefail
    : "${PICKED_HARNESS_URL:?set PICKED_HARNESS_* in .env (expected http://127.0.0.1:4111)}"
    test -d fin-mastra-app/node_modules || (cd fin-mastra-app && bun install)

    # Trusted ingress: keyless dev, OpenBot's per-run role/tool guidance is accepted
    # without a token (0.0.0.0 bind tradeoff: see fin-mastra-app/src/mastra/index.ts).
    # MASTRA_TELEMETRY_DISABLED must be in the shell env: the mastra CLI reads it before
    # dotenv runs, so fin-mastra-app/.env cannot silence it.
    # env -u PORT: root .env sets PORT=3001; keep it away from the mastra CLI's own
    # process.env.PORT fallback as well as the app (MASTRA_PORT).
    # Mastra runs in the background BEFORE start.sh: the server's picked-harness Bot dials
    # the agent at boot, and start.sh's identity probe (server /api/copilotkit/info) hangs
    # while that Bot redials an unreachable agent — so start.sh waits on it in vain.
    # cleanup() resets the trap so Ctrl+C runs the teardown once (not on INT and again on
    # EXIT); the recipe keeps the repo root as cwd so scripts/stop.sh resolves.
    cleanup() {
      trap - EXIT INT TERM
      if [ -n "${MASTRA_PID:-}" ]; then
        pkill -TERM -P "$MASTRA_PID" 2>/dev/null || true
        kill "$MASTRA_PID" 2>/dev/null || true
        wait "$MASTRA_PID" 2>/dev/null || true
      fi
      bash scripts/stop.sh
    }
    trap cleanup EXIT INT TERM
    (cd fin-mastra-app && exec env -u PORT AG_UI_TRUSTED_INGRESS=true MASTRA_TELEMETRY_DISABLED=true bun run dev) &
    MASTRA_PID=$!
    MASTRA_READY=false
    deadline=$((SECONDS + 60))
    while (( SECONDS < deadline )); do
      if ! kill -0 "$MASTRA_PID" 2>/dev/null; then
        wait "$MASTRA_PID" 2>/dev/null || true
        echo "Mastra exited before becoming ready" >&2
        exit 1
      fi
      if curl -fsS --max-time 2 "http://127.0.0.1:${MASTRA_PORT:-4111}/agent/capabilities" >/dev/null 2>&1; then
        MASTRA_READY=true
        break
      fi
      sleep 1
    done
    if [ "$MASTRA_READY" != true ]; then
      echo "Mastra did not become ready on port ${MASTRA_PORT:-4111} within 60s" >&2
      exit 1
    fi

    # start.sh exits 0 once the stack is healthy (Compose detached, Vite backgrounded).
    bash scripts/start.sh

    # Hold the recipe on the Mastra dev server: Ctrl+C (or Mastra exiting) stops everything.
    wait "$MASTRA_PID"

# Run only the fin-mastra-app Mastra dev server with the same OpenBot link settings.
mastra:
    cd fin-mastra-app && env -u PORT AG_UI_TRUSTED_INGRESS=true MASTRA_TELEMETRY_DISABLED=true bun run dev

# Stop the OpenBot stack (Compose services and per-Bot computers).
stop:
    bash scripts/stop.sh
