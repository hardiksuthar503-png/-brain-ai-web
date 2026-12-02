import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

const app = express();
const port = Number(process.env.PORT || 3000);

const allowedOrigin = process.env.ALLOWED_ORIGIN;

app.use(helmet());
app.use(express.json({ limit: "32kb" }));

app.use(cors({
  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }

    if (allowedOrigin && origin === allowedOrigin) {
      return callback(null, true);
    }

    return callback(new Error("Origin not allowed"));
  }
}));

app.use("/api/", rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false
}));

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
    status: "online"
  });
});

app.post("/api/chat", (req, res) => {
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

  return res.status(503).json({
    error: "AI provider is not configured yet.",
    code: "AI_NOT_CONFIGURED"
  });
});

app.use((err, req, res, next) => {
  if (err.message === "Origin not allowed") {
    return res.status(403).json({
      error: "Website origin not allowed."
    });
  }

  return res.status(500).json({
    error: "Internal server error."
  });
});

app.listen(port, () => {
  console.log(
    `Brain AI Backend running on port ${port}`
  );
});
