// Publish: copy the signed-in editor's draft to "published", keep a history copy, and ask the host to rebuild the site.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  // Who is asking?
  const userClient = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: u } = await userClient.auth.getUser();
  const email = u?.user?.email;
  if (!email) return json({ error: "Please sign in again." }, 401);

  const db = createClient(url, service);
  const { data: admin } = await db.from("admins").select("role").ilike("email", email).maybeSingle();
  if (!admin) return json({ error: "This account is not allowed to publish." }, 403);

  const { note } = await req.json().catch(() => ({ note: "" }));
  const { data: draft } = await db.from("site_content").select("data").eq("id", "draft").maybeSingle();
  if (!draft) return json({ error: "There is no draft to publish yet." }, 400);

  const size = JSON.stringify(draft.data).length;
  if (size > 5_000_000) return json({ error: "The draft is unusually large. Please contact your developer." }, 400);

  const now = new Date().toISOString();
  const up = await db.from("site_content").upsert({ id: "published", data: draft.data, updated_at: now, updated_by: email });
  if (up.error) return json({ error: "Could not save the published version: " + up.error.message }, 500);
  await db.from("site_history").insert({ data: draft.data, published_by: email, note: String(note ?? "").slice(0, 200) });

  // Ask the host to rebuild. The address is a secret held here, never in the browser.
  const hook = Deno.env.get("VERCEL_DEPLOY_HOOK");
  if (!hook) return json({ ok: true, deployed: false, message: "Saved. The rebuild trigger is not set up yet." });
  const r = await fetch(hook, { method: "POST" });
  if (!r.ok) return json({ ok: true, deployed: false, message: "Saved, but the website could not be told to rebuild (" + r.status + ")." });
  return json({ ok: true, deployed: true });
});
