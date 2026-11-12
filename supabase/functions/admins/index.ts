// Manage who can use the editor. Owners only.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: u } = await userClient.auth.getUser();
  const me = u?.user?.email;
  if (!me) return json({ error: "Please sign in again." }, 401);

  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: admin } = await db.from("admins").select("role").ilike("email", me).maybeSingle();
  if (!admin || admin.role !== "owner") return json({ error: "Only an owner can do this." }, 403);

  const body = await req.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();

  async function findUserId(addr: string): Promise<string | null> {
    for (let page = 1; page < 20; page++) {
      const { data } = await db.auth.admin.listUsers({ page, perPage: 200 });
      const hit = data?.users?.find((x) => (x.email ?? "").toLowerCase() === addr);
      if (hit) return hit.id;
      if (!data?.users?.length || data.users.length < 200) break;
    }
    return null;
  }

  if (body.action === "list") {
    const { data } = await db.from("admins").select("email,role,created_at").order("created_at");
    return json({ admins: data ?? [] });
  }

  if (!EMAIL.test(email)) return json({ error: "That email address does not look right." }, 400);

  if (body.action === "add") {
    const password = String(body.password ?? "");
    if (password.length < 10) return json({ error: "The password must be at least 10 characters." }, 400);
    let id = await findUserId(email);
    if (id) {
      const r = await db.auth.admin.updateUserById(id, { password, email_confirm: true });
      if (r.error) return json({ error: r.error.message }, 400);
    } else {
      const r = await db.auth.admin.createUser({ email, password, email_confirm: true });
      if (r.error) return json({ error: r.error.message }, 400);
    }
    const role = body.role === "owner" ? "owner" : "editor";
    const { error } = await db.from("admins").upsert({ email, role });
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }

  if (body.action === "password") {
    const password = String(body.password ?? "");
    if (password.length < 10) return json({ error: "The password must be at least 10 characters." }, 400);
    const id = await findUserId(email);
    if (!id) return json({ error: "No such user." }, 404);
    const r = await db.auth.admin.updateUserById(id, { password });
    if (r.error) return json({ error: r.error.message }, 400);
    return json({ ok: true });
  }

  if (body.action === "remove") {
    if (email === me.toLowerCase()) return json({ error: "You cannot remove yourself." }, 400);
    await db.from("admins").delete().ilike("email", email);
    const id = await findUserId(email);
    if (id) await db.auth.admin.deleteUser(id);
    return json({ ok: true });
  }

  return json({ error: "Unknown action." }, 400);
});
