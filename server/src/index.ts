import express from "express";
import cors from "cors";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getNews } from "./news.js";
import { isNewsLanguage } from "./types.js";

const app = express();
app.use(cors());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/news", async (req, res) => {
  const requestedLanguage = req.query.language;
  if (requestedLanguage !== undefined && !isNewsLanguage(requestedLanguage)) {
    res.status(400).json({ error: "Unsupported news language" });
    return;
  }

  try {
    res.json(await getNews(req.query.refresh === "1", requestedLanguage ?? "en"));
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
