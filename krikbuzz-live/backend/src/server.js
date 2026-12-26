import "dotenv/config";
import express from "express";
import http from "node:http";
import cors from "cors";
import helmet from "helmet";
import { connectDB } from "./config/db.js";
import { seedAdmin } from "./config/seedAdmin.js";
import { ensureDemoMatch, startSimulator } from "./simulator/ballSimulator.js";
import { initWebSocket } from "./websocket/hub.js";
import authRoutes from "./routes/authRoutes.js";
import matchRoutes from "./routes/matchRoutes.js";

const app = express();
const server = http.createServer(app);
const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173").split(",").map(x => x.trim());

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin not allowed by CORS"));
  }
}));
app.use(express.json({ limit: "20kb" }));

app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);
app.use((req, res) => res.status(404).json({ message: "Route not found" }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || "Internal server error" });
});

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  try {
    await connectDB();
    await seedAdmin();
    await ensureDemoMatch();
    initWebSocket(server);
    server.listen(PORT, () => {
      console.log(`Krikbuzz API listening at http://localhost:${PORT}`);
      startSimulator();
    });
  } catch (error) {
    console.error("Startup failed:", error);
    process.exit(1);
  }
}

start();
