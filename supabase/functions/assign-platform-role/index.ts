import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const defaults:Record<string,object>={
 candidate_moderator:{review_reports:true,hide_comments:false,delete_comments:false,manage_live_chat:false,manage_accounts:false},
 senior_moderator:{review_reports:true,hide_comments:true,delete_comments:true,manage_live_chat:true,manage_accounts:false},
 developer:{manage_code:true,manage_platform_features:true,manage_moderation:true,manage_accounts:false,change_account_identity:false},
 channel_moderator:{manage_channel_comments:true,manage_live_chat:true,manage_channel_streams:true,manage_accounts:false},
 official_account:{official_badge:true,platform_announcements:true}
};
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
  const {data:actor}=await admin.from("profiles").select("is_founder").eq("id",user.id).maybeSingle();
  if(!actor?.is_founder)return new Response(JSON.stringify({error:"Rol atama yalnızca kurucuya açık."}),{status:403,headers:cors});
  const body=await req.json(),target=String(body.user_id||""),role=String(body.role_key||"");
  if(!target||!Object.hasOwn(defaults,role))return new Response(JSON.stringify({error:"Hedef hesap veya rol geçersiz."}),{status:400,headers:cors});
  const custom=body.permission_rules;
  if(custom!==undefined&&(!custom||Array.isArray(custom)||typeof custom!=="object"))return new Response(JSON.stringify({error:"Yetki kuralları JSON nesnesi olmalı."}),{status:400,headers:cors});
  const permissionRules={...defaults[role],...(custom||{})};
  if(role==="developer"){permissionRules.manage_accounts=false;permissionRules.change_account_identity=false;}
  const {error:roleError}=await admin.from("platform_roles").upsert({user_id:target,role_key:role,permission_rules:permissionRules,assigned_by:user.id},{onConflict:"user_id,role_key"});
  if(roleError)return new Response(JSON.stringify({error:roleError.message}),{status:400,headers:cors});
  if(role==="developer")await admin.from("profiles").update({is_developer:true}).eq("id",target);
  if(role==="official_account")await admin.from("profiles").update({is_verified:true}).eq("id",target);
  await admin.from("flame_admin_audit_log").insert({actor_id:user.id,target_user_id:target,action:"platform_role_assigned",details:{role_key:role,permission_rules:permissionRules}});
  return new Response(JSON.stringify({status:"assigned",role_key:role,permission_rules:permissionRules}),{status:200,headers:cors});
 }catch(e){return new Response(JSON.stringify({error:e instanceof Error?e.message:"Rol atanamadı."}),{status:500,headers:cors});}
});
