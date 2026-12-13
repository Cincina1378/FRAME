import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";
import nodemailer from "npm:nodemailer@6.9.16";
const SENDER="flameflamee1@gmail.com";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
async function digest(code:string,pepper:string){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(pepper),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(code));return [...new Uint8Array(sig)].map(b=>b.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers:cors});
 try{
  const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,password=Deno.env.get("GMAIL_APP_PASSWORD");
  if(!token)return new Response(JSON.stringify({error:"Oturum gerekli."}),{status:401,headers:cors});
  if(!password)return new Response(JSON.stringify({error:"Aile daveti için Gmail SMTP şifresi sunucu ayarlarında eksik."}),{status:503,headers:cors});
  const client=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}});
  const {data:{user},error}=await client.auth.getUser(token);
  if(error||!user)return new Response(JSON.stringify({error:"Oturum doğrulanamadı."}),{status:401,headers:cors});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const body=await req.json(),email=String(body.email||"").trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return new Response(JSON.stringify({error:"Geçerli e-posta adresi gir."}),{status:400,headers:cors});
  let target=null;
  for(let page=1;page<=10&&!target;page++){
   const {data,error:listError}=await admin.auth.admin.listUsers({page,perPage:1000});
   if(listError)throw listError;
   target=(data.users||[]).find(u=>(u.email||"").toLowerCase()===email)||null;
   if((data.users||[]).length<1000)break;
  }
  if(!target)return new Response(JSON.stringify({error:"Bu e-posta ile FLAME hesabı bulunamadı."}),{status:404,headers:cors});
  if(target.id===user.id)return new Response(JSON.stringify({error:"Kendi hesabını aile üyesi olarak ekleyemezsin."}),{status:400,headers:cors});
  const {data:adult}=await admin.from("profiles").select("age_band,adult_verified_at").eq("id",target.id).maybeSingle();
  if(adult?.age_band!=="18_plus"||!adult.adult_verified_at)return new Response(JSON.stringify({error:"Bu hesap 18+ aile üyesi olarak doğrulanmamış."}),{status:403,headers:cors});
  const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%900000+100000);
  const inviteId=crypto.randomUUID(),hash=await digest(code,service);
  const {error:saveError}=await admin.from("family_invites").upsert({id:inviteId,child_id:user.id,adult_id:target.id,code_hash:hash,status:"pending",expires_at:new Date(Date.now()+10*60*1000).toISOString()},{onConflict:"child_id,adult_id"});
  if(saveError)throw saveError;
  const mailer=nodemailer.createTransport({host:"smtp.gmail.com",port:465,secure:true,auth:{user:SENDER,pass:password}});
  await mailer.sendMail({from:'"FLAME" <'+SENDER+'>',to:email,subject:"FLAME aile bağlantısı doğrulaması",text:"FLAME aile bağlantısı kodun: "+code+"\nKod 10 dakika geçerlidir.",html:'<div style="font-family:Arial;background:#101010;color:#fff;padding:24px"><div style="max-width:500px;margin:auto;background:#1b1b1b;padding:24px;border-radius:14px"><h1>FLAME</h1><p>Aile bağlantısını doğrulamak için bu kodu gir:</p><h2 style="letter-spacing:8px">'+code+'</h2><p>Kod 10 dakika geçerlidir.</p></div></div>'});
  return new Response(JSON.stringify({status:"sent",message:"Doğrulama kodu gönderildi."}),{status:200,headers:cors});
 }catch(e){return new Response(JSON.stringify({error:e instanceof Error?e.message:"Davet gönderilemedi."}),{status:500,headers:cors});}
});
