import { escapeHtml } from "./http";
import { OWNER_EMAIL } from "./owner";

const DEFAULT_FROM = "HeelHitch <beth.t@example.com>";
const LIVE_ORIGIN = "https://heelhitch.apps.grok.bot";

export type PaidOrderAlert = {
  name: string | null;
  email: string | null;
  shippingName: string | null;
  shippingLine1: string | null;
  shippingLine2: string | null;
  shippingCity: string | null;
  shippingState: string | null;
  shippingPostalCode: string | null;
  shippingCountry: string | null;
  quantity: number;
  color: string | null;
  amountCents: number;
  currency: string;
};

export type CustomRequestAlert = {
  name: string;
  email: string;
  phone: string;
  quantity: number;
  engravingText: string;
  color: string;
  neededBy: string;
  notes: string;
};

export async function notifyPaidOrder(order: PaidOrderAlert): Promise<void> {
  const ordersUrl = `${appOrigin()}/orders`;
  const amount = formatAmount(order.amountCents, order.currency);
  const shipping = formatShipping(order);
  const lines = [
    "A paid HeelHitch pre-order was saved.",
    "",
    `Name: ${text(order.name)}`,
    `Email: ${text(order.email)}`,
    `Shipping address: ${shipping}`,
    `Quantity: ${order.quantity}`,
    `Color: ${text(order.color)}`,
    `Amount: ${amount}`,
    "",
    `Orders: ${ordersUrl}`,
  ];
  await sendOwnerEmail("New HeelHitch pre-order", lines.join("\n"), htmlBody("New HeelHitch pre-order", [
    ["Name", text(order.name)],
    ["Email", text(order.email)],
    ["Shipping address", shipping],
    ["Quantity", String(order.quantity)],
    ["Color", text(order.color)],
    ["Amount", amount],
  ], ordersUrl));
}

export async function notifyCustomRequest(request: CustomRequestAlert): Promise<void> {
  const ordersUrl = `${appOrigin()}/orders`;
  const lines = [
    "A HeelHitch custom / engraving request was submitted.",
    "",
    `Name: ${text(request.name)}`,
    `Email: ${text(request.email)}`,
    `Phone: ${text(request.phone)}`,
    `Quantity: ${request.quantity}`,
    `Engraving text: ${text(request.engravingText)}`,
    `Color: ${text(request.color)}`,
    `Needed by: ${text(request.neededBy)}`,
    `Notes: ${text(request.notes)}`,
    "",
    `Orders: ${ordersUrl}`,
  ];
  await sendOwnerEmail("New HeelHitch custom request", lines.join("\n"), htmlBody("New HeelHitch custom request", [
    ["Name", text(request.name)],
    ["Email", text(request.email)],
    ["Phone", text(request.phone)],
    ["Quantity", String(request.quantity)],
    ["Engraving text", text(request.engravingText)],
    ["Color", text(request.color)],
    ["Needed by", text(request.neededBy)],
    ["Notes", text(request.notes)],
  ], ordersUrl));
}

async function sendOwnerEmail(subject: string, textBody: string, html: string): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim() ?? "";
  if (!key) return;
  try {
    const from = process.env.RESEND_FROM?.trim() || DEFAULT_FROM;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [OWNER_EMAIL],
        subject,
        text: textBody,
        html,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.error(`owner email failed: ${response.status}`);
    }
  } catch {
    console.error("owner email failed");
  }
}

function appOrigin(): string {
  const configured = process.env.PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  return LIVE_ORIGIN;
}

function text(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? "";
  return trimmed || "—";
}

function formatAmount(cents: number, currency: string): string {
  const amount = (Number.isFinite(cents) ? cents / 100 : 0).toFixed(2);
  return currency.trim().toLowerCase() === "usd" || currency.trim() === ""
    ? `$${amount}`
    : `${amount} ${currency.trim().toUpperCase()}`;
}

function formatShipping(order: PaidOrderAlert): string {
  const cityLine = [order.shippingCity, order.shippingState, order.shippingPostalCode]
    .map((part) => part?.trim() ?? "")
    .filter(Boolean)
    .join(" ");
  const parts = [
    order.shippingName,
    order.shippingLine1,
    order.shippingLine2,
    cityLine,
    order.shippingCountry,
  ]
    .map((part) => part?.trim() ?? "")
    .filter(Boolean);
  return parts.length ? parts.join(", ") : "—";
}

function htmlBody(title: string, rows: [string, string][], ordersUrl: string): string {
  const items = rows
    .map(([label, value]) => `<tr><th align="left">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`)
    .join("");
  return `<p>${escapeHtml(title)}</p><table>${items}</table><p><a href="${escapeHtml(ordersUrl)}">${escapeHtml(ordersUrl)}</a></p>`;
}
