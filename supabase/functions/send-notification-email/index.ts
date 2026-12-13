import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";
import nodemailer from "npm:nodemailer@6.9.16";
const SENDER="flameflamee1@gmail.com";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const esc=(v:string)=>v.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers:cors});
 try{
  const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  if(!token)return new Response(JSON.stringify({error:"Oturum gerekli."}),{status:401,headers:cors});
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}});
  const {data:{user},error:authError}=await userClient.auth.getUser(token);
  if(authError||!user)return new Response(JSON.stringify({error:"Oturum doğrulanamadı."}),{status:401,headers:cors});
  const {notification_id}=await req.json();
  if(typeof notification_id!=="string")return new Response(JSON.stringify({error:"Bildirim kimliği gerekli."}),{status:400,headers:cors});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:n}=await admin.from("notifications").select("id,recipient_id,category,title,body,email_sent_at").eq("id",notification_id).eq("recipient_id",user.id).maybeSingle();
  if(!n)return new Response(JSON.stringify({error:"Bildirim bulunamadı."}),{status:404,headers:cors});
  if(n.email_sent_at)return new Response(JSON.stringify({status:"already_sent"}),{status:200,headers:cors});
  const {data:p}=await admin.from("notification_preferences").select("*").eq("user_id",user.id).maybeSingle();
  const pref:Record<string,string>={video:"video_notifications",subscriber:"new_subscribers",comment:"comments",reply:"comment_replies",comment_like:"comment_likes",video_like:"video_likes",live:"live_notifications",message:"message_notifications"};
  if(!p||p.muted_all||!p.email_notifications||(pref[n.category]&&!p[pref[n.category]]))return new Response(JSON.stringify({status:"skipped_by_preferences"}),{status:200,headers:cors});
  const {data:u}=await admin.auth.admin.getUserById(user.id);
  if(!u.user?.email)return new Response(JSON.stringify({error:"E-posta adresi bulunamadı."}),{status:400,headers:cors});
  const password=Deno.env.get("GMAIL_APP_PASSWORD");
  if(!password)return new Response(JSON.stringify({error:"Gmail uygulama şifresi sunucu ayarlarında eksik."}),{status:503,headers:cors});
  const title=String(n.title||"FLAME bildirimi").slice(0,160);
  const body=n.category==="message"&&!p.email_message_preview?"FLAME'de yeni bir mesajın var. Mesaj içeriği gizlilik ayarın nedeniyle e-postaya eklenmedi.":String(n.body||"");
  const mailer=nodemailer.createTransport({host:"smtp.gmail.com",port:465,secure:true,auth:{user:SENDER,pass:password}});
  await mailer.sendMail({from:'"FLAME" <'+SENDER+'>',to:u.user.email,subject:title,text:title+"\n\n"+body,html:'<div style="font-family:Arial;background:#101010;color:#fff;padding:24px"><div style="max-width:560px;margin:auto;background:#1b1b1b;padding:24px;border-radius:14px"><h1>FLAME</h1><h2>'+esc(title)+'</h2><p>'+esc(body)+'</p></div></div>'});
  await admin.from("notifications").update({email_sent_at:new Date().toISOString()}).eq("id",n.id);
  await admin.from("email_outbox").insert({recipient_id:user.id,notification_id:n.id,template_key:n.category,status:"sent",sent_at:new Date().toISOString()});
  return new Response(JSON.stringify({status:"sent"}),{status:200,headers:cors});
 }catch(e){return new Response(JSON.stringify({error:e instanceof Error?e.message:"E-posta gönderilemedi."}),{status:500,headers:cors});}
});
