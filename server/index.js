import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const processedDir = path.join(rootDir, "data", "processed");
const distDir = path.join(rootDir, "dist");
const app = express();
const port = process.env.PORT || 3001;

app.use(express.json());

async function readJson(name) {
  const raw = await fs.readFile(path.join(processedDir, name), "utf8");
  return JSON.parse(raw);
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "job-visual-analytics" });
});

app.get("/api/dashboard", async (_req, res, next) => {
  try {
    res.json(await readJson("dashboard.json"));
  } catch (error) {
    next(error);
  }
});

app.use(express.static(distDir));

app.use((error, _req, res, _next) => {
  res.status(500).json({ error: error.message });
});

const server = app.listen(port, "127.0.0.1", () => {
  console.log(`API server running at http://127.0.0.1:${port}`);
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.log(`API server at http://127.0.0.1:${port} is already running; reusing it.`);
    process.exit(0);
  }
  throw error;
});
