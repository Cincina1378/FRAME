import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";
import nodemailer from "npm:nodemailer@6.9.16";

const SENDER = "flameflamee1@gmail.com";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, c => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[c]!));

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers:cors});
  if (req.method !== "POST") return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers:cors});
  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i,"");
    if (!token) return new Response(JSON.stringify({error:"Oturum gerekli."}),{status:401,headers:cors});

    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const userClient = createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}});
    const {data:{user},error:userError} = await userClient.auth.getUser(token);
    if (userError || !user) return new Response(JSON.stringify({error:"Oturum doğrulanamadı."}),{status:401,headers:cors});

    const {notification_id} = await req.json();
    if (typeof notification_id !== "string") return new Response(JSON.stringify({error:"Bildirim kimliği gerekli."}),{status:400,headers:cors});
    const admin = createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:n,error:nError} = await admin.from("notifications").select("id,recipient_id,category,title,body,caption,email_sent_at").eq("id",notification_id).eq("recipient_id",user.id).maybeSingle();
    if (nError || !n) return new Response(JSON.stringify({error:"Bildirim bulunamadı."}),{status:404,headers:cors});
    if (n.email_sent_at) return new Response(JSON.stringify({status:"already_sent"}),{status:200,headers:cors});

    const {data:prefs} = await admin.from("notification_preferences").select("*").eq("user_id",user.id).maybeSingle();
    const prefKey: Record<string,string> = {
      video:"video_notifications",subscriber:"new_subscribers",comment:"comments",reply:"comment_replies",
      comment_like:"comment_likes",video_like:"video_likes",live:"live_notifications",message:"message_notifications"
    };
    if (!prefs || prefs.muted_all || !prefs.email_notifications || (prefKey[n.category] && !prefs[prefKey[n.category]])) {
      return new Response(JSON.stringify({status:"skipped_by_preferences"}),{status:200,headers:cors});
    }

    const {data:authUser,error:authError} = await admin.auth.admin.getUserById(user.id);
    const recipient = authUser?.user?.email;
    if (authError || !recipient) return new Response(JSON.stringify({error:"Hesabın e-posta adresi bulunamadı."}),{status:400,headers:cors});

    const appPassword = Deno.env.get("GMAIL_APP_PASSWORD");
    if (!appPassword) return new Response(JSON.stringify({error:"FLAME e-posta gönderimi için Gmail uygulama şifresi sunucu ayarlarında eksik."}),{status:503,headers:cors});

    const isMessage = n.category === "message";
    const messagePreview = isMessage && prefs.email_message_preview;
    const body = isMessage && !messagePreview ? "FLAME'de yeni bir mesajın var. İçeriği gizlilik ayarın nedeniyle e-postaya eklenmedi." : (n.body || "");
    const title = String(n.title || "FLAME bildirimi").slice(0,160);
    const transporter = nodemailer.createTransport({
      host:"smtp.gmail.com",port:465,secure:true,
      auth:{user:SENDER,pass:appPassword}
    });
    await transporter.sendMail({
      from:'"FLAME" <'+SENDER+'>',
      to:recipient,
      subject:title,
      text:title+"\n\n"+body+"\n\nFLAME",
      html:'<div style="font-family:Arial,sans-serif;background:#101010;color:#f5f5f5;padding:28px"><div style="max-width:560px;margin:auto;background:#1b1b1b;border:1px solid #333;border-radius:16px;padding:24px"><h1 style="margin:0 0 18px;font-size:24px">FLAME</h1><h2 style="font-size:18px">'+escapeHtml(title)+'</h2><p style="line-height:1.6;color:#ddd">'+escapeHtml(body)+'</p><p style="color:#888;font-size:12px">Bu e-posta FLAME bildirim hizmeti tarafından gönderildi.</p></div></div>'
    });
    await admin.from("notifications").update({email_sent_at:new Date().toISOString()}).eq("id",n.id);
    await admin.from("email_outbox").insert({recipient_id:user.id,notification_id:n.id,template_key:n.category,status:"sent",sent_at:new Date().toISOString()});
    return new Response(JSON.stringify({status:"sent"}),{status:200,headers:cors});
  } catch (error) {
    return new Response(JSON.stringify({error:"E-posta gönderilemedi: "+(error instanceof Error ? error.message : "unknown")}),{status:500,headers:cors});
  }
});
