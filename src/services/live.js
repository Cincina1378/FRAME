import { supabase } from "../lib/supabase.js";

export async function scheduleLive({channelId,title,description="",streamType="normal",scheduledAt=null}) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Canlı yayın açmak için giriş yap.");
  const {count,error:countError}=await supabase.from("subscriptions").select("*",{count:"exact",head:true}).eq("channel_id",channelId);
  if(countError) throw countError;
  if((count||0)<10) throw new Error("Canlı yayın açmak için en az 10 abone gerekli.");
  const {data,error}=await supabase.from("live_streams").insert({
    owner_id:user.id,channel_id:title?channelId:channelId,title,description,stream_type:streamType,scheduled_at:scheduledAt,status:scheduledAt?"scheduled":"live"
  }).select("*").single();
  if(error) throw error;
  return data;
}

export async function createDevicePairCode(streamId=null,deviceLabel="Cihaz") {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const code=String(Math.floor(100000+Math.random()*900000));
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(code));
  const hash=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
  const {error}=await supabase.from("live_device_pairs").insert({
    owner_id:user.id,stream_id:streamId,pairing_code_hash:hash,device_label,expires_at:new Date(Date.now()+5*60*1000).toISOString()
  });
  if(error) throw error;
  return {code,expiresInSeconds:300};
}
