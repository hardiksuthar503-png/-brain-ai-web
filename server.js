
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

const app = express();
const port = Number(process.env.PORT || 3000);

// Render proxy configuration
app.set("trust proxy", 1);

// Environment variables
const allowedOrigin = process.env.ALLOWED_ORIGIN;
const apiKey = process.env.GEMINI_API_KEY;

// Security
app.use(helmet());
app.use(express.json({ limit: "32kb" }));

// CORS
app.use(cors({
  origin(origin, callback) {
    if (!origin || (allowedOrigin && origin === allowedOrigin)) {
      return callback(null, true);
    }

    return callback(new Error("Origin not allowed"));
  }
}));

// Rate limiting
app.use("/api/", rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false
}));

// Home
app.get("/", (req, res) => {
  res.json({
    name: "Brain AI",
    status: "Backend is running"
  });
});

// Health check
app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "Brain AI Backend",
    status: "online",
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY)
  });
});

// AI Chat
app.post("/api/chat", async (req, res) => {
  const message =
    typeof req.body?.message === "string"
      ? req.body.message.trim()
      : "";

  if (!message) {
    return res.status(400).json({
      error: "Please enter a message."
    });
  }

  if (message.length > 8000) {
    return res.status(413).json({
      error: "Message is too long."
    });
  }

  if (!apiKey) {
    return res.status(503).json({
      error: "Gemini API key is not configured."
    });
  }

  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          model: "gemini-4-hydrogen",
          input: message
        }),
        signal: AbortSignal.timeout(60000)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", response.status);

      return res.status(502).json({
        error: "Gemini could not process your request."
      });
    }

    const reply = data.output_text;

    if (!reply) {
      return res.status(502).json({
        error: "Gemini returned an empty response."
      });
    }

    return res.json({
      reply,
      model: "gemini-4-hydrogen"
    });

  } catch (error) {
    console.error("Chat request failed:", error.message);

    return res.status(500).json({
      error: "Unable to connect to Gemini. Please try again."
    });
  }
});

// Error handler
app.use((err, req, res, next) => {
  if (err.message === "Origin not allowed") {
    return res.status(403).json({
      error: "Website origin not allowed."
    });
  }

  console.error("Server error:", err.message);

  return res.status(500).json({
    error: "Internal server error."
  });
});

// Start server
app.listen(port, () => {
  console.log(`Brain AI Backend running on port ${port}`);
});
