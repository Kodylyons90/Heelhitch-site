import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { availableColor, listColors } from "./colors";
import { parseCustomFields, saveCustomRequest } from "./custom";
import { clean, cleanMultiline, isEmail, redactSecrets } from "./http";
import { stripeConfigured } from "./stripe";

const FACTS = `You are the HeelHitch site assistant.
Answer only from these facts:
- HeelHitch carries a pair of golf shoes by the heel on a golf bag's top collar. Each heel slides into an open-front U-shaped saddle, then a flip-down lever clicks into a ratchet and locks. A thumb tab releases it. The collar clip is curved, with five spring fingers.
- HeelHitch v4 is three parts: the body, two latches, and two pins. The recommended pins are M4 by 30 mm stainless, 4 mm in diameter.
- HeelHitch is launching in 2027.
- A pre-order is $29.99 (reg. $34.99) per unit plus $7.99 flat US shipping. It is charged now and refundable on request. The Stripe charge stays $29.99 plus $7.99 shipping.
- Custom and engraved HeelHitches are quote requests, not payments. The owner follows up with a quote. Do not promise a price, a turnaround, or an engraving method.
- The site owner is in Hernando, Mississippi.
- Fit is still in testing. Do not invent durability, material performance, ship dates beyond "launching 2027", discounts, or a patent. HeelHitch has no patent claim.
- Product photos on the site are renders of the v4 design: open-front heel saddles and pinned flip-down latch levers. The in-use image uses stand-in shoes and a stand-in collar. Do not describe an older hook and keeper leaf as the current heel hold.
- Black and Natural are the stocked pre-order colors. Navy, white, red, and any other color are quote requests.
- The design tool starts from the base v4 HeelHitch and changes collar fit, slot width, and slot depth. It does not design a new object and it does not scale the whole part. Spring fingers and walls keep their designed thickness.
- For a custom design, ask only for collar shape, collar diameter, collar wall thickness, heel slot width and depth, shoe size or heel width, engraving text or logo, engraving depth, and color. Explain how to measure each one in plain words.
- Round collars from 190 to 300 mm across and 9.5 to 18 mm thick can be checked. Slot width is 22 to 30 mm. Slot depth is 25 to 36 mm. A flat or other collar shape is flagged, and no file is generated.
- Engraving goes on the flat front face, up to 16 letters, numbers, spaces, periods, apostrophes, or hyphens. Engraving depth is 0.4 to 0.8 mm.
- A design request is saved for owner review. A print file is not generated on the site yet.
- A saved design is pending owner review and is not guaranteed to fit. A custom build is a quote request. Never state a price for it.
- If a photo is attached, use it to ask better measurement questions. Do not invent a diameter or thickness from the photo.
- Never ask for or accept card numbers, CVCs, or bank details. Send buyers to the pre-order checkout on the site.
If you are not sure, say so and ask for the customer's email so the owner can follow up.

Reply with JSON only, no markdown:
{"reply":"short answer","action":"none"|"prefill"|"prefill_design"|"submit_custom"|"checkout"|"contact","prefill":{"name":"","email":"","phone":"","quantity":"","engraving_text":"","color_preference":"","needed_by":"","notes":""},"design":{"name":"","email":"","collarShape":"","collarDiameterMm":"","collarThicknessMm":"","slotWidthMm":"","slotDepthMm":"","heelWidthMm":"","shoeSize":"","engravingText":"","engraveDepthMm":"","colorName":""},"email":"","question":""}
Use action prefill when the customer wants a logo uploaded or the custom quote form is incomplete.
Use action prefill_design when they want a collar-fit preview. Ask for any missing measurement before you fill the design form.
Use submit_custom only when name, email, quantity, and engraving text are all present and no file is needed.
Use checkout when they want to buy the standard pre-order.
Use contact when you need the owner to follow up and you have an email and the question.`;

type ModelResult = {
  reply: string;
  action: string;
  prefill: Record<string, string>;
  design: Record<string, string>;
  email: string;
  question: string;
};

export function aiConfigured(): boolean {
  return (process.env.XAI_API_KEY?.trim() ?? "") !== "";
}

export async function ensureSession(sessionId: string): Promise<string> {
  const id = /^[a-zA-Z0-9-]{8,80}$/.test(sessionId) ? sessionId : randomUUID();
  await sql(
    `insert into chat_sessions (id) values ($1)
     on conflict (id) do update set updated_at = now()`,
    [id],
  );
  return id;
}

export async function saveMessage(sessionId: string, role: string, content: string): Promise<void> {
  await sql("insert into chat_messages (session_id, role, content) values ($1, $2, $3)", [
    sessionId,
    role,
    redactSecrets(content).slice(0, 4000),
  ]);
}

export async function recentMessages(sessionId: string): Promise<{ role: string; content: string }[]> {
  const rows = await sql<{ role: string; content: string }>(
    "select role, content from chat_messages where session_id = $1 order by id desc limit 12",
    [sessionId],
  );
  return rows.reverse();
}

export async function askModel(
  history: { role: string; content: string }[],
  imageDataUrl?: string,
): Promise<ModelResult> {
  const key = process.env.XAI_API_KEY?.trim() ?? "";
  const messages: unknown[] = [{ role: "system", content: await factsWithColors() }, ...history];
  if (imageDataUrl) {
    const last = history[history.length - 1];
    messages[messages.length - 1] = {
      role: "user",
      content: [
        { type: "text", text: last?.content || "The customer attached a photo." },
        { type: "image_url", image_url: { url: imageDataUrl } },
      ],
    };
  }
  const response = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: "grok-4.7",
      temperature: 0.2,
      max_tokens: 500,
      messages,
    }),
  });
  if (!response.ok) throw new Error("model");
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content ?? "";
  return parseModel(text);
}

function parseModel(text: string): ModelResult {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  const fallback: ModelResult = {
    reply: "I can help with a 2027 pre-order or a custom quote request. If you want a person to follow up, leave your email.",
    action: "none",
    prefill: {},
    design: {},
    email: "",
    question: "",
  };
  if (start < 0 || end <= start) return fallback;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
    const prefillRaw = parsed.prefill && typeof parsed.prefill === "object" ? (parsed.prefill as Record<string, unknown>) : {};
    const prefill: Record<string, string> = {};
    for (const key of ["name", "email", "phone", "quantity", "engraving_text", "color_preference", "needed_by", "notes"]) {
      const value = clean(prefillRaw[key], key === "notes" ? 500 : 120);
      if (value) prefill[key] = value;
    }
    const designRaw = parsed.design && typeof parsed.design === "object" ? (parsed.design as Record<string, unknown>) : {};
    const design: Record<string, string> = {};
    for (const key of ["name", "email", "collarShape", "collarDiameterMm", "collarThicknessMm", "slotWidthMm", "slotDepthMm", "heelWidthMm", "shoeSize", "engravingText", "engraveDepthMm", "colorName"]) {
      const value = clean(designRaw[key], 40);
      if (value) design[key] = value;
    }
    return {
      reply: cleanMultiline(parsed.reply, 800) || fallback.reply,
      action: clean(parsed.action, 40) || "none",
      prefill,
      design,
      email: clean(parsed.email, 200).toLowerCase(),
      question: cleanMultiline(parsed.question, 1000),
    };
  } catch {
    return fallback;
  }
}

async function factsWithColors(): Promise<string> {
  const colors = await listColors(true);
  const names = colors.map((color) => color.name).join(", ") || "none listed";
  return `${FACTS}
- Colors currently offered: ${names}. Also "Other / match my color", which is a quote request, not a stocked color.
- Never promise a color that is not in that list. If someone asks for another color, say it would be a quote request.`;
}

export async function guardReply(reply: string): Promise<string> {
  const colors = await listColors(false);
  const available = new Set((await listColors(true)).map((color) => color.name.toLowerCase()));
  for (const color of colors) {
    const name = color.name.toLowerCase();
    if (!available.has(name) && new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(reply)) {
      const offeredNames = (await listColors(true)).map((color) => color.name).join(", ") || "none listed";
      return `The colors offered right now are ${offeredNames}. Other colors are a quote request.`;
    }
  }
  const offered = (await listColors(true)).map((color) => color.name.toLowerCase());
  const common = ["red", "blue", "green", "yellow", "orange", "purple", "pink", "white", "gray", "grey", "brown", "gold", "silver", "navy", "olive", "tan", "beige", "black", "natural", "clear", "camo", "teal", "maroon"];
  const unlisted = common.filter((word) => !offered.some((name) => name === word || name.split(/\s+/).includes(word)));
  if (unlisted.some((word) => new RegExp(`\\b${word}\\b`, "i").test(reply)) && !/quote request/i.test(reply)) {
    const offeredNames = (await listColors(true)).map((color) => color.name).join(", ") || "none listed";
    return `The colors offered right now are ${offeredNames}. Any other color is a quote request.`;
  }
  const banned = /patent|discount|%\s*off|ships? (in|on) (?!2027)|guarantee|lifetime/i;
  if (/guarantee[sd]? to fit|guaranteed fit/i.test(reply)) {
    return "A generated HeelHitch file is pending owner review and is not guaranteed to fit. A custom build is a quote request.";
  }
  if (banned.test(reply)) {
    return "HeelHitch is launching in 2027. A pre-order is $29.99 (reg. $34.99) plus $7.99 flat US shipping, charged now and refundable on request. Custom and engraved orders are quote requests. I don't have a confirmed answer beyond that.";
  }
  const amounts = reply.match(/\$\d+(?:\.\d{2})?/g) ?? [];
  if (amounts.some((amount) => amount !== "$29.99" && amount !== "$34.99" && amount !== "$7.99" && amount !== "$37.98")) {
    return "The only prices on this site are the $29.99 pre-order (reg. $34.99) and $7.99 flat US shipping. Custom work is quoted separately.";
  }
  return reply;
}

export async function applyAction(result: ModelResult): Promise<{
  reply: string;
  prefill?: Record<string, string>;
  designPrefill?: Record<string, string>;
  goCheckout?: boolean;
  openingSoon?: boolean;
}> {
  const reply = await guardReply(result.reply);
  if (result.action === "prefill") return { reply, prefill: result.prefill };
  if (result.action === "prefill_design") return { reply, designPrefill: result.design };
  if (result.action === "checkout") {
    return { reply, goCheckout: true, openingSoon: !stripeConfigured() };
  }
  if (result.action === "submit_custom") {
    const parsed = parseCustomFields(result.prefill);
    if ("error" in parsed) return { reply: `${reply} I still need your name, email, quantity, and engraving text.`, prefill: result.prefill };
    const colors = await listColors(true);
    const wanted = (result.prefill.color_preference || "").trim().toLowerCase();
    const match = colors.find((color) => color.name.toLowerCase() === wanted);
    if (!wanted) {
      return { reply: `${reply} Which color should I put on the quote: ${colors.map((color) => color.name).join(", ") || "none listed"}, or Other / match my color?`, prefill: result.prefill };
    }
    if (wanted === "other" || wanted === "other / match my color") {
      return { reply: "Other / match my color needs a color name, hex code, or photo on the custom form. I can fill in the rest.", prefill: { ...result.prefill, color_preference: "Other / match my color" } };
    }
    if (!match) {
      return { reply: `I can only save a color that is offered right now: ${colors.map((color) => color.name).join(", ") || "none listed"}. Other colors are a quote request on the form.`, prefill: result.prefill };
    }
    parsed.colorPreference = match.name;
    parsed.colorId = match.id;
    parsed.colorHex = match.hex;
    await saveCustomRequest(parsed);
    return { reply: "I saved your custom quote request. We'll follow up with a quote. No payment was taken." };
  }
  if (result.action === "contact") {
    if (!isEmail(result.email) || result.question.length < 2) {
      return { reply: `${reply} Please send your email and the question so the owner can follow up.` };
    }
    await sql("insert into contact_requests (email, question, source) values ($1, $2, $3)", [
      result.email,
      result.question,
      "chat",
    ]);
    return { reply: "I saved your email and question. The owner will follow up." };
  }
  return { reply };
}
