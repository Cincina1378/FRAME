import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
async function digest(code:string,pepper:string){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(pepper),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(code));return [...new Uint8Array(sig)].map(b=>b.toString(16).padStart(2,"0")).join("");}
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
  const {child_id,code}=await req.json(),clean=String(code||"").trim();
  if(!/^[0-9]{6}$/.test(clean)||typeof child_id!=="string")return new Response(JSON.stringify({error:"Altı haneli kod ve çocuk hesap bilgisi gerekli."}),{status:400,headers:cors});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:adult}=await admin.from("profiles").select("age_band,adult_verified_at").eq("id",user.id).maybeSingle();
  if(adult?.age_band!=="18_plus"||!adult.adult_verified_at)return new Response(JSON.stringify({error:"Aile bağlantısını onaylamak için 18+ doğrulaması gerekli."}),{status:403,headers:cors});
  const {data:invite}=await admin.from("family_invites").select("*").eq("child_id",child_id).eq("adult_id",user.id).eq("status","pending").maybeSingle();
  if(!invite||new Date(invite.expires_at).getTime()<Date.now())return new Response(JSON.stringify({error:"Davet bulunamadı veya süresi doldu."}),{status:404,headers:cors});
  if(await digest(clean,service)!==invite.code_hash)return new Response(JSON.stringify({error:"Doğrulama kodu yanlış."}),{status:401,headers:cors});
  await admin.from("family_invites").update({status:"verified",verified_at:new Date().toISOString()}).eq("id",invite.id);
  const {error:linkError}=await admin.from("family_links").upsert({adult_id:user.id,child_id,status:"active",verified_at:new Date().toISOString()},{onConflict:"adult_id,child_id"});
  if(linkError)throw linkError;
  return new Response(JSON.stringify({status:"verified"}),{status:200,headers:cors});
 }catch(e){return new Response(JSON.stringify({error:e instanceof Error?e.message:"Aile bağlantısı doğrulanamadı."}),{status:500,headers:cors});}
});
