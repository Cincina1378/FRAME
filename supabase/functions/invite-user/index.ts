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
  const password=Deno.env.get("GMAIL_APP_PASSWORD");
  if(!password)return new Response(JSON.stringify({error:"Davet e-postası için Gmail uygulama şifresi sunucu ayarlarında eksik."}),{status:503,headers:cors});
  const client=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}});
  const {data:{user},error}=await client.auth.getUser(token);
  if(error||!user)return new Response(JSON.stringify({error:"Oturum doğrulanamadı."}),{status:401,headers:cors});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:founder}=await admin.from("profiles").select("is_founder").eq("id",user.id).maybeSingle();
  if(!founder?.is_founder)return new Response(JSON.stringify({error:"Yalnızca FLAME kurucusu hesap davet edebilir."}),{status:403,headers:cors});
  const body=await req.json(),email=String(body.email||"").trim().toLowerCase(),username=String(body.username||"").trim().replace(/^@/,"").toLowerCase(),displayName=String(body.display_name||username).trim().slice(0,40);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^[a-z0-9_]{3,32}$/.test(username))return new Response(JSON.stringify({error:"E-posta veya kullanıcı adı geçerli değil."}),{status:400,headers:cors});
  const {data:existing}=await admin.from("profiles").select("id").eq("username",username).maybeSingle();
  if(existing)return new Response(JSON.stringify({error:"Bu kullanıcı adı zaten alınmış."}),{status:409,headers:cors});
  const temporary=crypto.randomUUID()+"Aa9!";
  const {data:created,error:createError}=await admin.auth.admin.createUser({email,password:temporary,email_confirm:false,app_metadata:{flame_admin_invite:"true"},user_metadata:{username,display_name:displayName}});
  if(createError||!created.user)return new Response(JSON.stringify({error:createError?.message||"Hesap oluşturulamadı."}),{status:400,headers:cors});
  const {data:link,error:linkError}=await admin.auth.admin.generateLink({type:"recovery",email});
  if(linkError||!link.properties?.action_link){await admin.auth.admin.deleteUser(created.user.id);return new Response(JSON.stringify({error:"Şifre belirleme bağlantısı üretilemedi."}),{status:500,headers:cors});}
  const mailer=nodemailer.createTransport({host:"smtp.gmail.com",port:465,secure:true,auth:{user:SENDER,pass:password}});
  await mailer.sendMail({from:'"FLAME" <'+SENDER+'>',to:email,subject:"FLAME hesap davetin",text:"FLAME hesabın hazır. Şifreni belirlemek için: "+link.properties.action_link,html:'<div style="font-family:Arial;background:#101010;color:#fff;padding:24px"><div style="max-width:560px;margin:auto;background:#1b1b1b;padding:24px;border-radius:14px"><h1>FLAME</h1><p>Merhaba '+esc(displayName)+', FLAME hesabın oluşturuldu.</p><p><a href="'+esc(link.properties.action_link)+'">Şifremi belirle</a></p></div></div>'});
  return new Response(JSON.stringify({status:"invited",username,email}),{status:200,headers:cors});
 }catch(e){return new Response(JSON.stringify({error:e instanceof Error?e.message:"Davet gönderilemedi."}),{status:500,headers:cors});}
});
