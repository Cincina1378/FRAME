import { supabase } from "../lib/supabase.js";

export async function submitReport({targetType,targetId,reason,details=""}) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Rapor göndermek için giriş yap.");
  const {data,error}=await supabase.from("content_reports").insert({reporter_id:user.id,target_type:targetType,target_id:targetId,reason_key:reason,details}).select("*").single();
  if(error) throw error;
  return data;
}

export async function listModerationQueue() {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const {data:profile}=await supabase.from("profiles").select("is_founder").eq("id",user.id).single();
  const {data:roleRows}=await supabase.from("platform_roles").select("role_key,permission_rules").eq("user_id",user.id);
  const canReview=profile?.is_founder||(roleRows||[]).some(r=>["candidate_moderator","senior_moderator","developer"].includes(r.role_key));
  if(!canReview) throw new Error("Moderasyon yetkin yok.");
  const {data,error}=await supabase.from("content_reports").select("*").eq("status","open").order("created_at",{ascending:true}).limit(100);
  if(error) throw error;
  return data||[];
}
