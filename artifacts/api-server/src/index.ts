import http from "node:http";
import app from "./app";
import { logger } from "./lib/logger";
import { seedIfEmpty, ensureAgentRegistry, ensureDefaultIndustries } from "./lib/seed";
import { seedAgentTemplates } from "./lib/agentTemplateCatalog";
import { warmLocalEmbedder } from "./lib/localEmbedder";
import { startEmbeddingRetryWorker } from "./lib/embeddingRetry";
import { recoverBackfillState } from "./lib/backfillProgress";
import { migratePlatformR2ConfigFromLegacy } from "./lib/migratePlatformR2Config";
import { migrateDropHybridSourceMode } from "./lib/migrateDropHybridSourceMode";
import { attachVoiceWebSocket } from "./lib/realtimeVoiceService";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function start() {
  try {
    await seedIfEmpty();
  } catch (err) {
    logger.error({ err }, "Failed to seed database");
  }
  try {
    // Idempotent — keeps the agent tool catalog up to date with the codebase
    // and back-fills the default Hiring Copilot agent for any business that
    // existed before the registry shipped.
    await ensureAgentRegistry();
  } catch (err) {
    logger.warn({ err }, "Failed to ensure agent registry");
  }
  try {
    await seedAgentTemplates();
  } catch (err) {
    logger.warn({ err }, "Failed to seed agent library templates");
  }
  try {
    await ensureDefaultIndustries();
  } catch (err) {
    logger.warn({ err }, "Failed to ensure default industries");
  }
  try {
    await migratePlatformR2ConfigFromLegacy();
  } catch (err) {
    logger.warn({ err }, "Failed to run platform R2 legacy migration");
  }
  try {
    await migrateDropHybridSourceMode();
  } catch (err) {
    logger.warn({ err }, "Failed to run drop-hybrid source-mode migration");
  }
  try {
    await recoverBackfillState();
  } catch (err) {
    logger.warn({ err }, "Failed to recover backfill state");
  }
  startEmbeddingRetryWorker();
  void warmLocalEmbedder();

  const server = http.createServer(app);
  attachVoiceWebSocket(server);

  server.listen(port, "127.0.0.1", () => {
    logger.info({ port }, "Server listening");
  });
  server.on("error", (err) => {
    logger.error({ err }, "Server error");
    process.exit(1);
  });
}

start();
