import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { protect, adminOnly } from "../middleware/auth.js";
import {
  getMatches, getBalls, simulate, submitPrediction, leaderboard,
  getChat, postChat, askMatch
} from "../controllers/matchController.js";

const router = Router();
const chatLimiter = rateLimit({
  windowMs: 10 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false,
  message: { message: "Chat rate limit: maximum 5 messages per 10 seconds" }
});

router.get("/", getMatches);
router.get("/:id/balls", getBalls);
router.get("/:id/leaderboard", leaderboard);
router.get("/:id/chat", getChat);
router.post("/:id/predictions", protect, submitPrediction);
router.post("/:id/chat", protect, chatLimiter, postChat);
router.post("/:id/ask", askMatch);
router.post("/:id/simulate", protect, adminOnly, simulate);

export default router;
