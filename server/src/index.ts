import express from "express";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getNews } from "./news.js";
import { SOURCES, sourceKey } from "./sources.js";

const app = express();

const SOURCE_KEYS = new Set(SOURCES.map((s) => sourceKey(s.language, s.category, s.name)));

/** The valid `exclude` query values; `value` is untrusted and may be missing, repeated or of any shape. */
function excludedKeys(value: unknown): Set<string> {
  const values: unknown[] = value === undefined ? [] : [value].flat();
  const keys = new Set<string>();
  const unknown: unknown[] = [];
  for (const v of values) {
    if (typeof v === "string" && SOURCE_KEYS.has(v)) keys.add(v);
    else unknown.push(v);
  }
  if (unknown.length > 0) {
    // JSON.stringify escapes line breaks, so a query value can't forge log lines.
    console.warn(`Ignoring ${unknown.length} unknown "exclude" values on /api/news: ${JSON.stringify(unknown).slice(0, 300)}`);
  }
  return keys;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/news", async (req, res) => {
  try {
    const language = req.query.lang === "pt" ? "pt" : "en";
    res.json(await getNews(language, req.query.refresh === "1", excludedKeys(req.query.exclude)));
  } catch (err) {
    console.error("Failed to load news:", err);
    res.status(502).json({ error: "Failed to load news" });
  }
});

const clientDist = fileURLToPath(new URL("../../client/dist", import.meta.url));

if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile("index.html", { root: clientDist });
  });
} else {
  app.get("/", (_req, res) => {
    res
      .type("text")
      .send("Client not built. Run `npm start` from the project root, or use `npm run dev` and open http://localhost:5173.");
  });
}

const PORT = Number(process.env.PORT ?? 4000);
app.listen(PORT, () => console.log(`Server listening on http://localhost:${PORT}`));
