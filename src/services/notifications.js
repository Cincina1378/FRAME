import { supabase } from "../lib/supabase.js";

const categoryPreference = {
  video:"video_notifications", subscriber:"new_subscribers", comment:"comments",
  reply:"comment_replies", comment_like:"comment_likes", video_like:"video_likes",
  live:"live_notifications", message:"message_notifications"
};

export async function getNotificationPreferences() {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const {data,error}=await supabase.from("notification_preferences").select("*").eq("user_id",user.id).single();
  if(error) throw error;
  return data;
}

export async function saveNotificationPreferences(changes) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const allowed=["muted_all","video_notifications","new_subscribers","comments","comment_replies","comment_likes","video_likes","live_notifications","message_notifications","email_notifications","email_message_preview"];
  const patch=Object.fromEntries(Object.entries(changes).filter(([k,v])=>allowed.includes(k)&&typeof v==="boolean"));
  const {data,error}=await supabase.from("notification_preferences").update({...patch,updated_at:new Date().toISOString()}).eq("user_id",user.id).select("*").single();
  if(error) throw error;
  return data;
}

export async function createNotification({recipientId,actorId=null,category,title,body="",caption="",targetUrl=null}) {
  const {data,error}=await supabase.from("notifications").insert({
    recipient_id:recipientId,actor_id:actorId,category,title,body,caption,target_url:targetUrl
  }).select("id,recipient_id,category,title,body").single();
  if(error) throw error;
  const {data:{session}}=await supabase.auth.getSession();
  if(session) {
    supabase.functions.invoke("send-notification-email",{body:{notification_id:data.id}})
      .catch(()=>{});
  }
  return data;
}

export async function listNotifications(limit=50) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const {data,error}=await supabase.from("notifications").select("*").eq("recipient_id",user.id).order("created_at",{ascending:false}).limit(limit);
  if(error) throw error;
  return data||[];
}
