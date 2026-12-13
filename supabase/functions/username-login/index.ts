import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: cors });

  try {
    const body = await req.json();
    const username = String(body.username || "").trim().replace(/^@/, "").toLowerCase();
    const password = String(body.password || "");
    if (!/^[a-z0-9_]{3,32}$/.test(username) || password.length < 1 || password.length > 256) {
      return new Response(JSON.stringify({ error: "Kullanıcı adı veya şifre hatalı." }), { status: 400, headers: cors });
    }

    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const publicKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    const { data: profile } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
    if (!profile) return new Response(JSON.stringify({ error: "Kullanıcı adı veya şifre hatalı." }), { status: 401, headers: cors });

    const { data: userData, error: userError } = await admin.auth.admin.getUserById(profile.id);
    const email = userData?.user?.email;
    if (userError || !email) return new Response(JSON.stringify({ error: "Kullanıcı adı veya şifre hatalı." }), { status: 401, headers: cors });

    const authResponse = await fetch(url + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: publicKey, Authorization: "Bearer " + publicKey },
      body: JSON.stringify({ email, password })
    });
    const session = await authResponse.json();
    if (!authResponse.ok) return new Response(JSON.stringify({ error: "Kullanıcı adı veya şifre hatalı." }), { status: 401, headers: cors });
    return new Response(JSON.stringify(session), { status: 200, headers: cors });
  } catch {
    return new Response(JSON.stringify({ error: "Giriş şu anda tamamlanamadı." }), { status: 400, headers: cors });
  }
});
