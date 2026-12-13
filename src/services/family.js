import { supabase } from "../lib/supabase.js";

export async function listFamilyLinks() {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const {data,error}=await supabase.from("family_links").select("*").or("adult_id.eq."+user.id+",child_id.eq."+user.id);
  if(error) throw error;
  return data||[];
}

export async function inviteFamilyMember(childUserId) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const {data,error}=await supabase.from("family_links").insert({adult_id:user.id,child_id:childUserId}).select("*").single();
  if(error) throw error;
  return data;
}

export async function updateFamilyControls(childId,changes) {
  const allowed=["daily_limit_minutes","disable_messages","disable_uploads","disable_comments","disable_likes"];
  const patch=Object.fromEntries(Object.entries(changes).filter(([k])=>allowed.includes(k)));
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const {data,error}=await supabase.from("family_controls").upsert({child_id:childId,...patch,updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:"child_id"}).select("*").single();
  if(error) throw error;
  return data;
}

export async function requestExtraTime(minutes) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const {data,error}=await supabase.from("family_time_requests").insert({child_id:user.id,requested_minutes:minutes}).select("*").single();
  if(error) throw error;
  return data;
}

export async function recordActiveSeconds(seconds) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user||document.visibilityState!=="visible") return;
  const today=new Date().toISOString().slice(0,10);
  const {data,error}=await supabase.from("family_usage_daily").upsert({
    child_id:user.id,usage_date:today,active_seconds:Math.max(0,Math.floor(seconds)),updated_at:new Date().toISOString()
  },{onConflict:"child_id,usage_date"}).select("*").single();
  if(error) throw error;
  return data;
}
