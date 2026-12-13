import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const hex=(bytes:Uint8Array)=>[...bytes].map(b=>b.toString(16).padStart(2,"0")).join("");
async function derive(password:string,saltHex:string){
 const salt=Uint8Array.from(saltHex.match(/.{2}/g)||[],x=>parseInt(x,16));
 const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
 const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:310000},material,256);
 return hex(new Uint8Array(bits));
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers:cors});
 try{
  const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  if(!token)return new Response(JSON.stringify({error:"Oturum gerekli."}),{status:401,headers:cors});
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const client=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false}});
  const {data:{user},error}=await client.auth.getUser(token);
  if(error||!user)return new Response(JSON.stringify({error:"Oturum doğrulanamadı."}),{status:401,headers:cors});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:profile}=await admin.from("profiles").select("is_founder,is_developer").eq("id",user.id).maybeSingle();
  if(!profile?.is_founder&&!profile?.is_developer)return new Response(JSON.stringify({error:"Geliştirici yetkin yok."}),{status:403,headers:cors});
  const body=await req.json(),action=String(body.action||""),password=String(body.password||"");
  const {data:credential}=await admin.from("developer_panel_credentials").select("password_salt,password_hash").eq("user_id",user.id).maybeSingle();
  if(action==="status")return new Response(JSON.stringify({setupRequired:!credential}),{status:200,headers:cors});
  if(password.length<8||password.length>128)return new Response(JSON.stringify({error:"Geliştirici paneli şifresi 8–128 karakter olmalı."}),{status:400,headers:cors});
  if(!credential&&action==="set"){
   const salt=crypto.getRandomValues(new Uint8Array(16)),saltHex=hex(salt),hash=await derive(password,saltHex);
   const {error:saveError}=await admin.from("developer_panel_credentials").insert({user_id:user.id,password_salt:saltHex,password_hash:hash});
   if(saveError)return new Response(JSON.stringify({error:"Geliştirici şifresi kaydedilemedi."}),{status:500,headers:cors});
   return new Response(JSON.stringify({status:"password_created"}),{status:200,headers:cors});
  }
  if(!credential)return new Response(JSON.stringify({error:"Önce geliştirici paneli şifresi oluştur."}),{status:409,headers:cors});
  if(await derive(password,credential.password_salt)!==credential.password_hash)return new Response(JSON.stringify({error:"Geliştirici paneli şifresi yanlış."}),{status:401,headers:cors});
  if(action==="verify")return new Response(JSON.stringify({status:"verified"}),{status:200,headers:cors});
  return new Response(JSON.stringify({error:"Desteklenmeyen işlem."}),{status:400,headers:cors});
 }catch(e){return new Response(JSON.stringify({error:e instanceof Error?e.message:"İşlem tamamlanamadı."}),{status:500,headers:cors});}
});
