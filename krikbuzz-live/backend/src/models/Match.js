import mongoose from "mongoose";

const matchSchema = new mongoose.Schema({
  matchId: { type: String, required: true, unique: true, index: true },
  team1: { type: String, default: "India" },
  team2: { type: String, default: "Australia" },
  runs: { type: Number, default: 0 },
  wickets: { type: Number, default: 0 },
  legalBalls: { type: Number, default: 0 },
  innings: { type: Number, default: 1 },
  seq: { type: Number, default: 0 },
  status: { type: String, enum: ["live", "completed"], default: "live" },
  lastOverRuns: { type: Number, default: 0 }
}, { timestamps: true });

export default mongoose.model("Match", matchSchema);
