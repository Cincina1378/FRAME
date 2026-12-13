import { supabase } from "../lib/supabase.js";
import { createNotification } from "./notifications.js";
export async function sendDirectMessage(recipientId,content,extra={}){
 const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Oturum gerekli.");
 const {data:controls}=await supabase.from("family_controls").select("disable_messages").eq("child_id",user.id).maybeSingle();
 if(controls?.disable_messages)throw new Error("Aile kontrolü mesajlaşmayı kapattı.");
 const text=String(content||"").trim();if(!text&&!extra.media_url)throw new Error("Mesaj boş olamaz.");
 const {data,error}=await supabase.from("messages").insert({sender_id:user.id,recipient_id:recipientId,content:text,media_url:extra.media_url||null,attachment_type:extra.attachment_type||null,reply_to:extra.reply_to||null,video_timestamp_seconds:Number.isInteger(extra.video_timestamp_seconds)?extra.video_timestamp_seconds:null,voice_duration_seconds:Number.isInteger(extra.voice_duration_seconds)?extra.voice_duration_seconds:null}).select("*").single();
 if(error)throw error;await createNotification({recipientId,actorId:user.id,category:"message",title:"Yeni FLAME mesajı",body:"FLAME'de yeni bir mesajın var."});return data;
}
export async function listDirectMessages(otherUserId,limit=100){
 const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Oturum gerekli.");
 const {data,error}=await supabase.from("messages").select("*").or("and(sender_id.eq."+user.id+",recipient_id.eq."+otherUserId+"),and(sender_id.eq."+otherUserId+",recipient_id.eq."+user.id+")").order("created_at",{ascending:true}).limit(limit);
 if(error)throw error;return data||[];
}
export async function sendFriendRequest(recipientId){const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Oturum gerekli.");const {data,error}=await supabase.from("friend_requests").insert({sender_id:user.id,recipient_id:recipientId}).select("*").single();if(error)throw error;return data;}
export async function setPrivateNickname(targetId,nickname){const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Oturum gerekli.");const {error}=await supabase.from("user_nicknames").upsert({owner_id:user.id,target_id:targetId,nickname:String(nickname).trim()},{onConflict:"owner_id,target_id"});if(error)throw error;}
export async function getMyStreaks(){const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Oturum gerekli.");const {data,error}=await supabase.from("dm_streaks").select("*").or("user_low.eq."+user.id+",user_high.eq."+user.id);if(error)throw error;return data||[];}