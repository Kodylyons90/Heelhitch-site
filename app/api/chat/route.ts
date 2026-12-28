import { aiConfigured, applyAction, askModel, ensureSession, recentMessages, saveMessage } from "@/lib/chat";
import { saveChatUpload } from "@/lib/design";
import { clean, cleanMultiline, clientIp, json, readJson, redactSecrets, sameSite } from "@/lib/http";
import { allow } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function POST(request: Request) {
  if (!sameSite(request)) return json({ error: "forbidden" }, 403);
  if (!aiConfigured()) return json({ fallback: true });
  const ip = clientIp(request);
  if (!(await allow(`chat:${ip}`, 12, 10 * 60 * 1000))) return json({ error: "slow down" }, 429);
  if (!(await allow(`chat-day:${ip}`, 40, 24 * 60 * 60 * 1000))) return json({ error: "slow down" }, 429);

  const contentType = request.headers.get("content-type") ?? "";
  let message = "";
  let sessionRaw = "";
  let imageDataUrl = "";
  let upload: { fileName: string; fileType: string; fileBytes: Buffer } | null = null;

  if (contentType.includes("multipart/form-data")) {
    const length = Number(request.headers.get("content-length") ?? "0");
    if (length > 5 * 1024 * 1024) return json({ error: "too large" }, 413);
    const form = await request.formData();
    message = redactSecrets(cleanMultiline(form.get("message"), 500));
    sessionRaw = typeof form.get("sessionId") === "string" ? String(form.get("sessionId")) : "";
    const file = form.get("photo");
    if (file && typeof file !== "string" && file.size > 0) {
      if (file.size > 4 * 1024 * 1024 || !IMAGE_TYPES.has(file.type)) return json({ error: "file" }, 400);
      const bytes = Buffer.from(await file.arrayBuffer());
      upload = { fileName: clean(file.name, 120) || "upload", fileType: file.type, fileBytes: bytes };
      imageDataUrl = `data:${file.type};base64,${bytes.toString("base64")}`;
    }
  } else {
    const body = await readJson(request, 4000);
    if (!body) return json({ error: "invalid" }, 400);
    message = redactSecrets(cleanMultiline(body.message, 500));
    sessionRaw = typeof body.sessionId === "string" ? body.sessionId : "";
    if (/\b(?:\d[ -]*?){13,19}\b/.test(String(body.message ?? ""))) {
      return json({ reply: "Please don't send card details in chat. Use the pre-order checkout on the site." });
    }
  }

  if (message.length < 1 && !upload) return json({ error: "invalid" }, 400);
  if (!message) message = "I attached a photo for a custom HeelHitch.";
  const sessionId = await ensureSession(sessionRaw);
  if (upload) await saveChatUpload(sessionId, upload);
  await saveMessage(sessionId, "user", upload ? `${message} [photo attached]` : message);
  try {
    const history = await recentMessages(sessionId);
    const model = await askModel(history, imageDataUrl || undefined);
    const result = await applyAction(model);
    await saveMessage(sessionId, "assistant", result.reply);
    return json({ sessionId, ...result });
  } catch {
    await saveMessage(sessionId, "assistant", "The assistant is unavailable. Please leave your email and question.");
    return json({ sessionId, fallback: true, reply: "The assistant is unavailable. Please leave your email and question." });
  }
}
