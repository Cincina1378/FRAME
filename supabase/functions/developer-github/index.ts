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
function base64Utf8(value:string){
 const bytes=new TextEncoder().encode(value);let binary="";
 for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
 return btoa(binary);
}
async function github(path:string,method="GET",body?:unknown){
 const token=Deno.env.get("GITHUB_TOKEN");
 if(!token)throw new Error("GITHUB_TOKEN geliştirici sunucu ayarlarında tanımlı değil.");
 const response=await fetch("https://api.github.com/repos/Cincina1378/FRAME/contents/"+path,{
  method,headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"},
  body:body?JSON.stringify(body):undefined
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.message||"GitHub isteği başarısız.");
 return data;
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
  const body=await req.json(),password=String(body.password||""),action=String(body.action||"");
  if(password.length<8)return new Response(JSON.stringify({error:"Geliştirici paneli şifresi gerekli."}),{status:400,headers:cors});
  const {data:credential}=await admin.from("developer_panel_credentials").select("password_salt,password_hash").eq("user_id",user.id).maybeSingle();
  if(!credential||await derive(password,credential.password_salt)!==credential.password_hash)return new Response(JSON.stringify({error:"Geliştirici paneli şifresi doğrulanamadı."}),{status:401,headers:cors});
  if(!Deno.env.get("GITHUB_TOKEN"))return new Response(JSON.stringify({error:"GITHUB_TOKEN eksik. Site içinden GitHub düzenlemesi için bu gizli anahtar Supabase Edge Function Secrets bölümüne eklenmeli."}),{status:503,headers:cors});
  const path=String(body.path||"").replace(/^\/+|\/+$/g,"");
  const safe=path==="index.html"||path==="README.md"||path.startsWith("src/")||path.startsWith("supabase/")||path.startsWith("api/");
  if(action!=="list"&&!safe)return new Response(JSON.stringify({error:"Bu dosya yolu düzenleme kapsamı dışında."}),{status:400,headers:cors});
  if(action==="read"){
   const file=await github(path);
   const content=atob(String(file.content||"").replace(/\s/g,""));
   const bytes=Uint8Array.from(content,c=>c.charCodeAt(0));
   return new Response(JSON.stringify({path,sha:file.sha,content:new TextDecoder().decode(bytes)}),{status:200,headers:cors});
  }
  if(action==="write"){
   const content=String(body.content||"");
   if(content.length>500000)return new Response(JSON.stringify({error:"Dosya 500 KB sınırını aşıyor."}),{status:413,headers:cors});
   let sha;
   try{sha=(await github(path)).sha;}catch(e){if(!(e instanceof Error)||!e.message.toLowerCase().includes("not found"))throw e;}
   const saved=await github(path,"PUT",{message:String(body.message||"Update from FLAME developer panel").slice(0,120),content:base64Utf8(content),branch:"main",...(sha?{sha}:{})});
   return new Response(JSON.stringify({status:"saved",path,commit:saved.commit?.sha}),{status:200,headers:cors});
  }
  if(action==="delete"){
   const file=await github(path);
   const deleted=await github(path,"DELETE",{message:String(body.message||"Delete file from FLAME developer panel").slice(0,120),sha:file.sha,branch:"main"});
   return new Response(JSON.stringify({status:"deleted",path,commit:deleted.commit?.sha}),{status:200,headers:cors});
  }
  if(action==="list"){
   const response=await fetch("https://api.github.com/repos/Cincina1378/FRAME/git/trees/main?recursive=1",{headers:{Authorization:"Bearer "+Deno.env.get("GITHUB_TOKEN"),Accept:"application/vnd.github+json"}});
   const tree=await response.json();
   if(!response.ok)throw new Error(tree.message||"GitHub dosya listesi alınamadı.");
   return new Response(JSON.stringify({files:(tree.tree||[]).filter((x:any)=>x.type==="blob").map((x:any)=>x.path)}),{status:200,headers:cors});
  }
  return new Response(JSON.stringify({error:"Desteklenmeyen işlem."}),{status:400,headers:cors});
 }catch(e){return new Response(JSON.stringify({error:e instanceof Error?e.message:"GitHub işlemi tamamlanamadı."}),{status:500,headers:cors});}
});
