import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import Prediction from "../models/Prediction.js";
import ChatMessage from "../models/ChatMessage.js";
import { simulateOneBall } from "../simulator/ballSimulator.js";
import { moderateMessage } from "../services/aiService.js";
import { broadcastChat } from "../websocket/hub.js";

export async function getMatches(req, res) {
  const matches = await Match.find().lean();
  res.json(matches.map(match => ({
    ...match,
    overs: `${Math.floor(match.legalBalls / 6)}.${match.legalBalls % 6}`,
    runRate: match.legalBalls ? Number((match.runs / (match.legalBalls / 6)).toFixed(2)) : 0
  })));
}

export async function getBalls(req, res) {
  const since = Number(req.query.since ?? 0);
  if (!Number.isSafeInteger(since) || since < 0) return res.status(400).json({ message: "Invalid since sequence" });
  const match = await Match.findOne({ matchId: req.params.id });
  if (!match) return res.status(404).json({ message: "Match not found" });
  const balls = await Ball.find({ matchId: req.params.id, seq: { $gt: since } }).sort({ seq: 1 }).limit(2000).lean();
  res.json({ balls });
}

export async function simulate(req, res) {
  if (req.params.id !== "demo") return res.status(404).json({ message: "Match not found" });
  const ball = await simulateOneBall();
  res.status(201).json({ message: "Ball simulated", ball });
}

export async function submitPrediction(req, res) {
  const { innings, over, bucket } = req.body;
  if (!Number.isInteger(innings) || innings < 1 || !Number.isInteger(over) || over < 0 ||
      !["0-5", "6-10", "11+"].includes(bucket)) {
    return res.status(400).json({ message: "Valid innings, over and bucket are required" });
  }
  const match = await Match.findOne({ matchId: req.params.id });
  if (!match) return res.status(404).json({ message: "Match not found" });
  if (match.innings !== innings || Math.floor(match.legalBalls / 6) !== over || match.legalBalls % 6 !== 0) {
    return res.status(409).json({ message: "Predictions are locked once the over starts" });
  }
  try {
    const prediction = await Prediction.create({
      matchId: req.params.id, user: req.user._id, innings, over, bucket
    });
    return res.status(201).json({ prediction });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "You already predicted this over" });
    throw error;
  }
}

export async function leaderboard(req, res) {
  const rows = await Prediction.aggregate([
    { $match: { matchId: req.params.id } },
    { $group: { _id: "$user", points: { $sum: "$points" }, predictions: { $sum: 1 } } },
    { $sort: { points: -1, predictions: -1 } },
    { $limit: 50 },
    { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "user" } },
    { $unwind: "$user" },
    { $project: { _id: 0, userId: "$user._id", name: "$user.name", points: 1, predictions: 1 } }
  ]);
  res.json({ leaderboard: rows });
}

export async function getChat(req, res) {
  const messages = await ChatMessage.find({ matchId: req.params.id })
    .sort({ createdAt: -1 }).limit(50).populate("user", "name").lean();
  res.json({ messages: messages.reverse() });
}

export async function postChat(req, res) {
  const text = req.body.text?.trim();
  if (!text || text.length > 500) return res.status(400).json({ message: "Message must be 1-500 characters" });
  const moderation = await moderateMessage(text);
  if (!moderation.allowed) return res.status(422).json({ message: moderation.reason || "Message blocked by moderation" });
  const message = await ChatMessage.create({
    matchId: req.params.id, user: req.user._id, name: req.user.name, text
  });
  const publicMessage = {
    id: message._id.toString(), matchId: message.matchId, name: message.name,
    text: message.text, createdAt: message.createdAt
  };
  broadcastChat(publicMessage);
  res.status(201).json({ message: publicMessage });
}

export async function askMatch(req, res) {
  const question = req.body.question?.trim();
  if (!question || question.length > 300) return res.status(400).json({ message: "Question must be 1-300 characters" });
  const match = await Match.findOne({ matchId: req.params.id }).lean();
  if (!match) return res.status(404).json({ message: "Match not found" });

  // Numeric/statistical answers are computed from stored data, never guessed by the LLM.
  const topScorer = await Ball.aggregate([
    { $match: { matchId: req.params.id, innings: match.innings } },
    { $group: { _id: "$batsman", runs: { $sum: "$batRuns" } } },
    { $sort: { runs: -1 } }, { $limit: 1 }
  ]);
  const q = question.toLowerCase();
  let answer;
  if (/(score|runs|wicket|overs|run rate)/i.test(q)) {
    answer = `${match.team1} vs ${match.team2}: ${match.runs}/${match.wickets} in ${Math.floor(match.legalBalls / 6)}.${match.legalBalls % 6} overs. Run rate: ${match.legalBalls ? (match.runs / (match.legalBalls / 6)).toFixed(2) : "0.00"}.`;
  } else if (/(top scorer|highest scorer|most runs)/i.test(q)) {
    answer = topScorer.length ? `Top scorer in the current innings is ${topScorer[0]._id}, with ${topScorer[0].runs} runs.` : "There is not enough stored batting data to identify a top scorer yet.";
  } else if (/(who.*bat|batsman)/i.test(q)) {
    const latest = await Ball.findOne({ matchId: req.params.id, innings: match.innings }).sort({ seq: -1 }).lean();
    answer = latest ? `The latest recorded batsman is ${latest.batsman}.` : "No batting data is available yet.";
  } else {
    answer = "I can answer questions about the stored score, run rate, wickets, overs and top scorer. The available match data does not support that question yet.";
  }
  res.json({ answer });
}
