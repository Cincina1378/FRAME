import { supabase } from "../lib/supabase.js";
import { recordRecapEvent } from "./recap.js";

export async function followChannel(channelId) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const {error}=await supabase.from("subscriptions").insert({subscriber_id:user.id,channel_id:channelId});
  if(error) throw error;
  await recordRecapEvent("subscription",channelId);
}

export async function unfollowChannel(channelId) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const {error}=await supabase.from("subscriptions").delete().eq("subscriber_id",user.id).eq("channel_id",channelId);
  if(error) throw error;
}

export async function toggleVideoLike(videoId,liked) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  if(liked) {
    const {error}=await supabase.from("video_likes").delete().eq("video_id",videoId).eq("user_id",user.id);
    if(error) throw error;
  } else {
    const {error}=await supabase.from("video_likes").insert({video_id:videoId,user_id:user.id});
    if(error) throw error;
    await recordRecapEvent("like",videoId);
  }
}

export async function publishChannelPost({channelId,content,mediaUrl=null,visibility="public"}) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const {data,error}=await supabase.from("channel_posts").insert({channel_id:channelId,owner_id:user.id,content,media_url:mediaUrl,visibility}).select("*").single();
  if(error) throw error;
  await recordRecapEvent("post",data.id);
  return data;
}

export async function saveWatchPosition(videoId,seconds) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) return;
  const {error}=await supabase.from("watch_history").upsert({
    user_id:user.id,video_id:videoId,last_position_seconds:Math.max(0,Math.floor(seconds)),last_watched_at:new Date().toISOString()
  },{onConflict:"user_id,video_id"});
  if(error) throw error;
}
