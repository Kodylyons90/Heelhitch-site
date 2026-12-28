import { sql } from "@/lib/db";
import { escapeHtml } from "@/lib/http";
import { ownerIdentity } from "@/lib/owner";

export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;

export async function GET(request: Request) {
  const owner = await ownerIdentity(request);
  if (!owner) {
    return new Response(deniedPage(), {
      status: 401,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" },
    });
  }
  const [orders, waitlist, inquiries, custom, matches, colors, contacts, chats, designs] = await Promise.all([
    sql<Row>("select * from orders order by created_at desc limit 200"),
    sql<Row>("select id, email, bag_type, bag_model, created_at from waitlist_signups order by created_at desc limit 200"),
    sql<Row>("select id, inquiry_type, name, email, organization, event_date, quantity, message, created_at from inquiries order by created_at desc limit 200"),
    sql<Row>("select id, name, email, phone, quantity, engraving_text, color_preference, match_name, match_hex, needed_by, notes, file_name, created_at from custom_requests order by created_at desc limit 200"),
    sql<Row>("select id, name, email, quantity, source, match_name, match_hex, notes, file_name, created_at from color_match_requests order by created_at desc limit 200"),
    sql<Row>("select id, name, hex, available from colors order by sort_order, id"),
    sql<Row>("select id, email, question, source, created_at from contact_requests order by created_at desc limit 200"),
    sql<Row>(`select s.id, s.updated_at, string_agg(m.role || ': ' || m.content, E'\n' order by m.id) as transcript
              from chat_sessions s join chat_messages m on m.session_id = s.id
              group by s.id, s.updated_at order by s.updated_at desc limit 100`),
    sql<Row>(`select id, name, email, status, model_id, params_json, issues_json, flags_json, strain, review_label,
                     collar_name, logo_name, reference_name, stl_bytes is not null as has_stl, step_bytes is not null as has_step, created_at
              from design_requests order by created_at desc limit 200`),
  ]);
  const note = owner.verified && owner.simulated
    ? "<p>Local preview: the viewer is simulated, not a real sign-in.</p>"
    : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Orders | HeelHitch</title><link rel="stylesheet" href="/styles.css"></head><body>
  <header class="site-head"><div class="wrap nav"><a class="brand" href="/"><span class="brand-word">HeelHitch</span></a></div></header>
  <main class="page" style="max-width:1100px">
  <h1>Orders and signups</h1>
  ${note}
  <h3>Colors</h3>
  ${colorManager(colors)}
  <h3>Pre-orders</h3>${table(["Date", "Name", "Email", "Qty", "Color", "Amount", "Ship to", "Session"], orders.map((row) => [
    fmt(row.created_at), str(row.name), str(row.email), str(row.quantity), str(row.color_name), money(row.amount_cents),
    [row.shipping_line1, row.shipping_city, row.shipping_state, row.shipping_postal_code].map(str).filter(Boolean).join(", "),
    str(row.stripe_session_id),
  ]))}
  <h3>Waitlist</h3>${table(["Date", "Email", "Bag", "Model"], waitlist.map((row) => [fmt(row.created_at), str(row.email), str(row.bag_type), str(row.bag_model)]))}
  <h3>Pro shop inquiries</h3>${table(["Date", "Type", "Name", "Email", "Org", "Qty", "Message"], inquiries.map((row) => [fmt(row.created_at), str(row.inquiry_type), str(row.name), str(row.email), str(row.organization), str(row.quantity), str(row.message)]))}
  <h3>Custom design requests</h3>
  <p>Generated files are pending owner review and are not guaranteed to fit. Custom builds are quote requests.</p>
  ${table(["Date", "Name", "Email", "Status", "File", "Measurements", "Strain", "Notes"], designs.map((row) => {
    const id = Number(row.id);
    const links = [
      row.has_stl ? `<a href="/api/owner/design-file?id=${id}&amp;kind=stl">STL</a>` : "",
      row.has_step ? `<a href="/api/owner/design-file?id=${id}&amp;kind=step">STEP</a>` : "",
      `<a href="/api/owner/design-file?id=${id}&amp;kind=json">Build JSON</a>`,
      row.collar_name ? `<a href="/api/owner/design-file?id=${id}&amp;kind=collar">Collar photo</a>` : "",
      row.logo_name ? `<a href="/api/owner/design-file?id=${id}&amp;kind=logo">Logo</a>` : "",
      row.reference_name ? `<a href="/api/owner/design-file?id=${id}&amp;kind=reference">Reference</a>` : "",
    ].filter(Boolean).join(" · ");
    const strain = row.strain == null || row.strain === "" ? "" : `${(Number(row.strain) * 100).toFixed(2)}%`;
    return [fmt(row.created_at), str(row.name), str(row.email), designStatus(row.status), links, designMeasurements(row.params_json), strain, designNotes(row.flags_json, row.issues_json, row.review_label)];
  }))}
  <h3>Custom quote requests</h3>${table(["Date", "Name", "Email", "Phone", "Qty", "Engraving", "Color", "Match", "Needed by", "Notes", "File"], custom.map((row) => [fmt(row.created_at), str(row.name), str(row.email), str(row.phone), str(row.quantity), str(row.engraving_text), str(row.color_preference), [str(row.match_name), str(row.match_hex)].filter(Boolean).join(" "), str(row.needed_by), str(row.notes), row.file_name ? `<a href="/api/owner/custom-file?id=${Number(row.id)}">${escapeHtml(str(row.file_name))}</a>` : ""]))}
  <h3>Color match quote requests</h3>${table(["Date", "Name", "Email", "Qty", "From", "Color name", "Hex", "Notes", "Photo"], matches.map((row) => [fmt(row.created_at), str(row.name), str(row.email), str(row.quantity), str(row.source), str(row.match_name), str(row.match_hex), str(row.notes), row.file_name ? `<a href="/api/owner/match-file?id=${Number(row.id)}">${escapeHtml(str(row.file_name))}</a>` : ""]))}
  <h3>Contact requests</h3>${table(["Date", "Email", "Source", "Question"], contacts.map((row) => [fmt(row.created_at), str(row.email), str(row.source), str(row.question)]))}
  <h3>Chat transcripts</h3>${table(["Updated", "Session", "Transcript"], chats.map((row) => [fmt(row.updated_at), str(row.id), `<pre style="white-space:pre-wrap;margin:0">${escapeHtml(str(row.transcript))}</pre>`]))}
  </main></body></html>`;
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" },
  });
}

function deniedPage(): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Orders | HeelHitch</title><link rel="stylesheet" href="/styles.css"></head><body><main class="page"><h1>Owner only</h1><p>This view is only for the HeelHitch owner, signed in with Grok Bot.</p><p><a href="/">Back to the site</a></p></main></body></html>`;
}

function colorManager(colors: Row[]): string {
  const rows = colors.map((color) => {
    const id = Number(color.id);
    const available = color.available === true || color.available === "t";
    const hex = /^#[0-9A-Fa-f]{6}$/.test(str(color.hex)) ? str(color.hex) : "#1C1C1C";
    return `<tr>
      <td>${escapeHtml(str(color.name))}</td>
      <td><span class="swatch-chip" style="background:${hex}"></span> ${escapeHtml(hex)}</td>
      <td>${available ? "Available" : "Unavailable"}</td>
      <td>
        <button type="button" data-color-action="availability" data-id="${id}" data-available="${available ? "false" : "true"}">${available ? "Mark unavailable" : "Mark available"}</button>
        <button type="button" data-color-action="remove" data-id="${id}">Remove</button>
      </td>
    </tr>`;
  }).join("");
  return `<div class="orders-wrap"><table class="orders-table"><thead><tr><th>Name</th><th>Hex</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
  <form id="color-add" class="wl" style="max-width:420px;margin-bottom:32px">
    <div class="field"><label for="color-name">New color name</label><input id="color-name" name="name" required maxlength="40"></div>
    <div class="field"><label for="color-hex">Hex</label><input id="color-hex" name="hex" required maxlength="7" placeholder="#1C1C1C"></div>
    <button class="btn btn-primary" type="submit">Add color</button>
    <p class="form-msg" id="color-msg" role="status"></p>
  </form>
  <script>
    function postColor(body) {
      return fetch("/api/owner/colors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
        .then(function (r) { if (!r.ok) throw new Error("color"); location.reload(); });
    }
    document.getElementById("color-add").addEventListener("submit", function (e) {
      e.preventDefault();
      postColor({ action: "add", name: document.getElementById("color-name").value, hex: document.getElementById("color-hex").value })
        .catch(function () { document.getElementById("color-msg").textContent = "Could not add that color."; });
    });
    document.querySelectorAll("[data-color-action]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var action = btn.getAttribute("data-color-action");
        var id = Number(btn.getAttribute("data-id"));
        if (action === "remove") postColor({ action: "remove", id: id });
        else postColor({ action: "availability", id: id, available: btn.getAttribute("data-available") === "true" });
      });
    });
  </script>`;
}

function table(headers: string[], rows: string[][]): string {
  if (rows.length === 0) return "<p>None yet.</p>";
  const head = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("");
  const body = rows
    .map((row) => `<tr>${row.map((cell, i) => `<td>${headers[i] === "File" || headers[i] === "Photo" || headers[i] === "Transcript" ? cell : escapeHtml(cell)}</td>`).join("")}</tr>`)
    .join("");
  return `<div class="orders-wrap"><table class="orders-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function designStatus(value: unknown): string {
  const status = str(value);
  if (status === "awaiting_build") return "Awaiting build";
  if (status === "pending_review") return "Pending review";
  if (status === "rejected") return "Rejected";
  return status;
}

function designMeasurements(raw: unknown): string {
  try {
    const params = JSON.parse(str(raw) || "{}") as Record<string, unknown>;
    return [
      params.collarShape ? `${str(params.collarShape)} collar` : "",
      params.collarDiameterMm != null ? `diameter ${str(params.collarDiameterMm)} mm` : "",
      params.collarThicknessMm != null ? `wall ${str(params.collarThicknessMm)} mm` : "",
      params.slotWidthMm != null ? `slot ${str(params.slotWidthMm)} mm` : "",
      params.slotDepthMm != null ? `slot depth ${str(params.slotDepthMm)} mm` : "",
      params.engraveDepthMm != null ? `engrave ${str(params.engraveDepthMm)} mm` : "",
      params.engravingText ? `text ${str(params.engravingText)}` : "",
      params.colorName ? str(params.colorName) : "",
      params.shoeSize ? `shoe ${str(params.shoeSize)}` : "",
      params.heelWidthMm != null && params.heelWidthMm !== "" ? `heel ${str(params.heelWidthMm)} mm` : "",
    ].filter(Boolean).join(" · ");
  } catch {
    return str(raw);
  }
}

function plainDesignNote(text: string): string {
  return text.replace(/The v4 CadQuery build script is not in this app\. It lives off-repo, so the generator is stubbed\.\s*/g, "A print file is not ready yet. ");
}

function designNotes(...parts: unknown[]): string {
  const notes: string[] = [];
  for (const part of parts) {
    const text = str(part).trim();
    if (!text || text === "[]") continue;
    try {
      const parsed = JSON.parse(text) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === "string" && item) notes.push(plainDesignNote(item));
          else if (item && typeof item === "object" && "message" in item) notes.push(plainDesignNote(str((item as { message: unknown }).message)));
        }
        continue;
      }
    } catch {
      // Plain review labels are stored as text, not JSON.
    }
    notes.push(plainDesignNote(text));
  }
  return notes.join(" ");
}

function str(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function fmt(value: unknown): string {
  if (!value) return "";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? str(value) : date.toISOString().slice(0, 16).replace("T", " ");
}

function money(value: unknown): string {
  const cents = Number(value);
  if (!Number.isFinite(cents)) return "";
  return `$${(cents / 100).toFixed(2)}`;
}
