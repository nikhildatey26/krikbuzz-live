import { GoogleGenerativeAI } from "@google/generative-ai";

let model;

function getModel() {
  if (!process.env.GEMINI_API_KEY) return null;
  if (!model) {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    model = genAI.getGenerativeModel({ model: process.env.GEMINI_MODEL || "gemini-2.0-flash" });
  }
  return model;
}

export async function moderateMessage(text) {
  const ai = getModel();
  if (!ai) {
    // Conservative basic fallback. Configure Gemini for contextual moderation.
    const blocked = /\b(kill yourself|threaten|slur-example)\b/i.test(text);
    return { allowed: !blocked, reason: blocked ? "Message violates chat rules" : "" };
  }
  try {
    const result = await ai.generateContent(
      `You moderate a public cricket fan chat. Decide if this message contains targeted abuse, hate, threats, sexual harassment, or severe profanity. Return ONLY JSON {"allowed":true|false,"reason":"short reason"}. Message: ${JSON.stringify(text)}`
    );
    const raw = result.response.text().replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(raw);
    return { allowed: parsed.allowed === true, reason: parsed.reason || "Message blocked by moderation" };
  } catch {
    // Fail closed if moderation provider errors.
    return { allowed: false, reason: "Moderation temporarily unavailable. Please retry." };
  }
}

export async function createCommentary(ball) {
  const ai = getModel();
  if (!ai) return fallbackCommentary(ball);
  try {
    const result = await ai.generateContent(
      `Write one short factual cricket commentary line using ONLY this delivery data. Do not infer player form, match context or statistics. Data: ${JSON.stringify({
        runs: ball.runs, batRuns: ball.batRuns, extras: ball.extras,
        extraType: ball.extraType, wicket: ball.wicket, over: ball.over,
        ballInOver: ball.ballInOver, batsman: ball.batsman, bowler: ball.bowler
      })}`
    );
    return result.response.text().trim().slice(0, 240) || fallbackCommentary(ball);
  } catch {
    return fallbackCommentary(ball);
  }
}

function fallbackCommentary(ball) {
  if (ball.wicket) return `${ball.bowler} takes a wicket!`;
  if (ball.extraType === "wide") return "Wide ball. One extra run added.";
  if (ball.extraType === "no-ball") return "No-ball called. One extra run added.";
  if (ball.batRuns === 6) return "That's six! Cleanly struck over the boundary.";
  if (ball.batRuns === 4) return "Four runs! Finds the boundary.";
  return `${ball.batRuns} run${ball.batRuns === 1 ? "" : "s"} from the delivery.`;
}
