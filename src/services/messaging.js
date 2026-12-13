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
export async function createGroupChat(title,memberIds=[]){
 const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Oturum gerekli.");
 const {data:group,error}=await supabase.from("chat_groups").insert({owner_id:user.id,title:String(title).trim().slice(0,80)}).select("*").single();
 if(error)throw error;
 const ids=[...new Set([user.id,...memberIds])];
 const {error:memberError}=await supabase.from("chat_group_members").insert(ids.map(id=>({group_id:group.id,user_id:id,role:id===user.id?"owner":"member"})));
 if(memberError)throw memberError;
 return group;
}
export async function listMyGroups(){
 const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Oturum gerekli.");
 const {data:members,error}=await supabase.from("chat_group_members").select("group_id,role").eq("user_id",user.id);
 if(error)throw error;
 const ids=(members||[]).map(x=>x.group_id);if(!ids.length)return [];
 const {data,error:groupError}=await supabase.from("chat_groups").select("*").in("id",ids).order("created_at",{ascending:false});
 if(groupError)throw groupError;return data||[];
}
export async function listGroupMessages(groupId,limit=100){
 const {data,error}=await supabase.from("chat_group_messages").select("*").eq("group_id",groupId).order("created_at",{ascending:true}).limit(limit);
 if(error)throw error;return data||[];
}
export async function sendGroupMessage(groupId,content,extra={}){
 const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Oturum gerekli.");
 const {data:controls}=await supabase.from("family_controls").select("disable_messages").eq("child_id",user.id).maybeSingle();
 if(controls?.disable_messages)throw new Error("Aile kontrolü mesajlaşmayı kapattı.");
 const {data,error}=await supabase.from("chat_group_messages").insert({group_id:groupId,sender_id:user.id,content:String(content||"").trim(),media_url:extra.media_url||null,attachment_type:extra.attachment_type||null}).select("*").single();
 if(error)throw error;return data;
}
export async function acceptFriendRequest(requestId,accept=true){
 const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Oturum gerekli.");
 const {error}=await supabase.from("friend_requests").update({status:accept?"accepted":"declined"}).eq("id",requestId).eq("recipient_id",user.id);
 if(error)throw error;
}
export async function listFriendRequests(){
 const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Oturum gerekli.");
 const {data,error}=await supabase.from("friend_requests").select("*").eq("recipient_id",user.id).eq("status","pending").order("created_at",{ascending:false});
 if(error)throw error;return data||[];
}
