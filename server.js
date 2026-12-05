
const steps = data.steps || data.interaction?.steps || [];

const reply = steps
  .filter(step => step.type === "model_output")
  .flatMap(step => step.content || [])
  .filter(item => item.type === "text")
  .map(item => item.text)
  .join("\n")
  .trim();

if (!reply) {
  console.error("Gemini response status:", data.status);
  console.error("Gemini step types:", steps.map(s => s.type));

  return res.status(502).json({
    error: "Gemini returned no text response."
  });
}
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

// Start server
app.listen(port, () => {
  console.log(`Brain AI Backend running on port ${port}`);
});
