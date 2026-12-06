
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

const app = express();
const port = Number(process.env.PORT || 10000);

app.set("trust proxy", 1);

const apiKey = process.env.GEMINI_API_KEY;

const allowedOrigins = (process.env.ALLOWED_ORIGIN || "")
  .split(",")
  .map(origin => origin.trim())
  .filter(Boolean);

const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

const GEMINI_TIMEOUT = 35000;
const MAX_ATTEMPTS = 3;

app.use(helmet());

app.use(cors({
  origin: (origin, callback) => {
    if (
      !origin ||
      allowedOrigins.length === 0 ||
      allowedOrigins.includes(origin)
    ) {
      return callback(null, true);
    }

    return callback(new Error("Origin not allowed"));
  }
}));

app.use(express.json({ limit: "1mb" }));

app.use("/api/", rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false
}));

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function extractReply(data) {
  if (
    typeof data.output_text === "string" &&
    data.output_text.trim()
  ) {
    return data.output_text.trim();
  }

  const steps = data.steps || data.interaction?.steps || [];

  return steps
    .filter(step => step.type === "model_output")
    .flatMap(step => step.content || [])
    .filter(item => item.type === "text")
    .map(item => item.text || "")
    .join("\n")
    .trim();
}

app.get("/", (req, res) => {
  res.json({
    name: "Brain AI",
    status: "Backend is running"
  });
});

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "Brain AI Backend",
    status: "online",
    geminiConfigured: Boolean(apiKey),
    model: MODEL,
    trustProxy: 1
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    if (!apiKey) {
      return res.status(503).json({
        error: "Gemini API key is not configured on the server."
      });
    }

    const message = req.body?.message;

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "Please enter a message."
      });
    }

    const endpoint =
      "https://generativelanguage.googleapis.com/v1beta/interactions";

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      let response;
      let data = {};

      try {
        const controller = new AbortController();

        const timeout = setTimeout(
          () => controller.abort(),
          GEMINI_TIMEOUT
        );

        try {
          response = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey
            },
            body: JSON.stringify({
              model: MODEL,
              input: message.trim()
            }),
            signal: controller.signal
          });
        } finally {
          clearTimeout(timeout);
        }

        const raw = await response.text();

        try {
          data = raw ? JSON.parse(raw) : {};
        } catch {
          data = {};
        }

      } catch (error) {
        console.error(
          `Gemini attempt ${attempt} failed:`,
          error.name,
          error.message
        );

        if (attempt < MAX_ATTEMPTS) {
          await wait(attempt * 2500);
          continue;
        }

        return res.status(504).json({
          error: "Gemini is taking too long. Please try again."
        });
      }

      if (!response.ok) {
        const status = response.status;
        const detail =
          data.error?.message || "Gemini API request failed.";

        console.error(
          `Gemini API attempt ${attempt}:`,
          status,
          detail
        );

        const retryable = [
          429, 500, 502, 503, 504
        ].includes(status);

        if (retryable && attempt < MAX_ATTEMPTS) {
          await wait(attempt * 2500);
          continue;
        }

        return res.status(status).json({
          error: status === 503
            ? "Gemini is temporarily busy. Please try again."
            : status === 429
            ? "Gemini request limit reached. Please wait."
            : "Gemini API request failed. Please try again."
        });
      }

      const reply = extractReply(data);

      if (!reply) {
        console.error(
          "Gemini returned an empty response:",
          JSON.stringify(data).slice(0, 1000)
        );

        if (attempt < MAX_ATTEMPTS) {
          await wait(attempt * 2500);
          continue;
        }

        return res.status(502).json({
          error: "Gemini returned an empty response. Please try again."
        });
      }

      console.log("Gemini response received successfully.");

      return res.json({
        reply,
        model: MODEL
      });
    }

    return res.status(503).json({
      error: "Gemini is temporarily unavailable."
    });

  } catch (error) {
    console.error("Chat route error:", error.message);

    return res.status(500).json({
      error: "Internal server error."
    });
  }
});

app.use((err, req, res, next) => {
  if (err.message === "Origin not allowed") {
    return res.status(403).json({
      error: "Website origin not allowed. Check ALLOWED_ORIGIN."
    });
  }

  console.error("Server error:", err.message);

  return res.status(500).json({
    error: "Internal server error."
  });
});

app.listen(port, () => {
  console.log("Brain AI Backend running on port", port);
  console.log("Brain AI model:", MODEL);
  console.log("Brain AI trust proxy:", 1);
});
