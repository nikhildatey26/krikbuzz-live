import mongoose from "mongoose";
import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import Prediction from "../models/Prediction.js";
import { broadcastBall } from "../websocket/hub.js";
import { createCommentary } from "../services/aiService.js";

const MATCH_ID = "demo";
const batsmen = ["Aarav Sharma", "Vihaan Patel", "Arjun Kumar", "Ishaan Singh"];
const bowlers = ["Alex Morgan", "Noah Wilson", "Liam Taylor"];

function randomDelivery() {
  const n = Math.random();
  let batRuns = 0, extras = 0, extraType = null, wicket = false, isLegal = true;
  if (n < 0.045) { extras = 1; extraType = "wide"; isLegal = false; }
  else if (n < 0.065) { extras = 1; extraType = "no-ball"; isLegal = false; }
  else if (n < 0.105) wicket = true;
  else if (n < 0.48) batRuns = 1;
  else if (n < 0.64) batRuns = 2;
  else if (n < 0.67) batRuns = 3;
  else if (n < 0.84) batRuns = 4;
  else if (n < 0.90) batRuns = 6;
  return { runs: batRuns + extras, batRuns, extras, extraType, wicket, isLegal };
}

async function scorePreviousOver(matchId, innings, completedOver, overRuns) {
  const predictions = await Prediction.find({
    matchId, innings, over: completedOver, scored: false
  });
  const actual = overRuns <= 5 ? "0-5" : overRuns <= 10 ? "6-10" : "11+";
  const order = ["0-5", "6-10", "11+"];
  for (const prediction of predictions) {
    const distance = Math.abs(order.indexOf(prediction.bucket) - order.indexOf(actual));
    prediction.points = distance === 0 ? 10 : distance === 1 ? 3 : 0;
    prediction.scored = true;
    await prediction.save();
  }
}

export async function simulateOneBall() {
  const session = await mongoose.startSession();
  let savedBall;
  try {
    await session.withTransaction(async () => {
      let match = await Match.findOne({ matchId: MATCH_ID }).session(session);
      if (!match) throw new Error("Demo match missing");
      if (match.wickets >= 10 || match.legalBalls >= 120) {
        match = await Match.findOneAndUpdate(
          { matchId: MATCH_ID },
          { $inc: { innings: 1 }, $set: { runs: 0, wickets: 0, legalBalls: 0, lastOverRuns: 0 } },
          { new: true, session }
        );
      }
      const delivery = randomDelivery();
      const over = Math.floor(match.legalBalls / 6);
      const ballInOver = (match.legalBalls % 6) + 1;
      const updated = await Match.findOneAndUpdate(
        { _id: match._id, seq: match.seq },
        { $inc: {
          seq: 1, runs: delivery.runs, wickets: delivery.wicket ? 1 : 0,
          legalBalls: delivery.isLegal ? 1 : 0, lastOverRuns: delivery.runs
        } },
        { new: true, session }
      );
      if (!updated) throw new Error("Concurrent simulator update; retry next tick");
      const [ball] = await Ball.create([{
        matchId: MATCH_ID, seq: updated.seq, innings: match.innings, over, ballInOver,
        ...delivery, batsman: batsmen[Math.floor(Math.random() * batsmen.length)],
        bowler: bowlers[Math.floor(Math.random() * bowlers.length)]
      }], { session });
      savedBall = ball.toObject();
      // At the end of an over, score predictions against that over's total.
      if (delivery.isLegal && ballInOver === 6) {
        await scorePreviousOver(MATCH_ID, match.innings, over, updated.lastOverRuns);
        await Match.updateOne({ matchId: MATCH_ID }, { $set: { lastOverRuns: 0 } }, { session });
      }
    });
    // Broadcast immediately after durable DB commit; AI never blocks the live feed.
    broadcastBall(savedBall);
    createCommentary(savedBall).then(async commentary => {
      await Ball.updateOne({ matchId: MATCH_ID, seq: savedBall.seq }, { $set: { commentary } });
      // Commentary update is intentionally separate; the ball event itself is never delayed.
    }).catch(error => console.error("Commentary generation:", error.message));
    return savedBall;
  } finally {
    await session.endSession();
  }
}

export async function ensureDemoMatch() {
  await Match.updateOne(
    { matchId: MATCH_ID },
    { $setOnInsert: { matchId: MATCH_ID, team1: "India", team2: "Australia" } },
    { upsert: true }
  );
}

export function startSimulator() {
  const interval = Math.max(1000, Number(process.env.SIMULATOR_INTERVAL_MS) || 3000);
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await simulateOneBall();
    } catch (error) {
      console.error("Simulator tick:", error.message);
    } finally {
      busy = false;
    }
  };
  setInterval(tick, interval);
  console.log(`Demo simulator scheduled every ${interval}ms`);
}
