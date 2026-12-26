import mongoose from "mongoose";

const chatMessageSchema = new mongoose.Schema({
  matchId: { type: String, required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  name: { type: String, required: true },
  text: { type: String, required: true, maxlength: 500 },
  moderated: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.model("ChatMessage", chatMessageSchema);
