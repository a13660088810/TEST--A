import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { runAgent, runAgentStream, runFallbackAgent } from "./agent.js";
import { getMealDetail, searchCocktails, searchMeals } from "./mealApi.js";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    openRouterConfigured: Boolean(process.env.OPENROUTER_API_KEY),
    model: process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini"
  });
});

app.post("/api/chat", async (req, res) => {
  const { message, history } = req.body || {};

  if (!message || typeof message !== "string") {
    res.status(400).json({ error: "message is required" });
    return;
  }

  try {
    const result = process.env.OPENROUTER_API_KEY
      ? await runAgent({ message, history: Array.isArray(history) ? history : [] })
      : await runFallbackAgent({ message, history: Array.isArray(history) ? history : [] });

    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Agent failed",
      detail: error.message
    });
  }
});

function sendSse(res, event) {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

app.post("/api/chat/stream", async (req, res) => {
  const { message, history } = req.body || {};

  if (!message || typeof message !== "string") {
    res.status(400).json({ error: "message is required" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  try {
    if (process.env.OPENROUTER_API_KEY) {
      await runAgentStream({
        message,
        history: Array.isArray(history) ? history : [],
        onEvent: (event) => sendSse(res, event)
      });
    } else {
      const result = await runFallbackAgent({ message, history: Array.isArray(history) ? history : [] });
      sendSse(res, { type: "cards", steps: result.steps, cards: result.cards, mode: result.mode });
      sendSse(res, { type: "delta", text: result.reply });
      sendSse(res, { type: "done" });
    }
  } catch (error) {
    console.error(error);
    sendSse(res, { type: "error", message: error.message });
  } finally {
    res.end();
  }
});

app.get("/api/meals/search", async (req, res) => {
  try {
    res.json(await searchMeals(req.query));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/meals/:id", async (req, res) => {
  try {
    res.json(await getMealDetail({ id: req.params.id }));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/cocktails/search", async (req, res) => {
  try {
    res.json(await searchCocktails(req.query));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(port, () => {
  console.log(`Recipe agent server listening on http://localhost:${port}`);
});
