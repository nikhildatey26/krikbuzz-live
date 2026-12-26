import mongoose from "mongoose";

const ballSchema = new mongoose.Schema({
  matchId: { type: String, required: true, index: true },
  seq: { type: Number, required: true },
  innings: { type: Number, required: true },
  over: { type: Number, required: true },
  ballInOver: { type: Number, required: true },
  runs: { type: Number, default: 0 },
  batRuns: { type: Number, default: 0 },
  extras: { type: Number, default: 0 },
  extraType: { type: String, default: null },
  isLegal: { type: Boolean, default: true },
  wicket: { type: Boolean, default: false },
  batsman: String,
  bowler: String,
  commentary: { type: String, default: "" }
}, { timestamps: true });

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
export default mongoose.model("Ball", ballSchema);
