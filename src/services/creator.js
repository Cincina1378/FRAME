import { supabase } from "../lib/supabase.js";

export async function saveVideoDraft({title="",description="",videoPath=null,thumbnailPath=null}) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const {data,error}=await supabase.from("video_drafts").insert({owner_id:user.id,title,description,video_path:videoPath,thumbnail_path:thumbnailPath}).select("*").single();
  if(error) throw error;
  return data;
}

export async function saveChapters(videoId,chapters) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const {error:deleteError}=await supabase.from("video_chapters").delete().eq("video_id",videoId);
  if(deleteError) throw deleteError;
  const rows=chapters.map((x,i)=>({video_id:videoId,title:String(x.title).slice(0,100),start_seconds:Math.max(0,Math.floor(x.start_seconds)),sort_order:i}));
  const {error}=await supabase.from("video_chapters").insert(rows);
  if(error) throw error;
}

export async function addCaption(videoId,languageCode,captionUrl,auto=false) {
  const {error}=await supabase.from("video_captions").upsert({video_id:videoId,language_code:languageCode,caption_url:captionUrl,is_auto_generated:auto},{onConflict:"video_id,language_code"});
  if(error) throw error;
}

export async function addDub(videoId,languageCode,audioUrl,source="creator_upload") {
  const {error}=await supabase.from("video_dubs").upsert({video_id:videoId,language_code:languageCode,audio_url:audioUrl,source,status:"ready"},{onConflict:"video_id,language_code"});
  if(error) throw error;
}

export async function createVideoPoll(videoId,question,options) {
  if(options.length<2||options.length>8) throw new Error("Anket 2–8 seçenek içermeli.");
  const {data:poll,error}=await supabase.from("video_polls").insert({video_id:videoId,question}).select("*").single();
  if(error) throw error;
  const {error:optionError}=await supabase.from("video_poll_options").insert(options.map((option_text,sort_order)=>({poll_id:poll.id,option_text,sort_order})));
  if(optionError) throw optionError;
  return poll;
}
