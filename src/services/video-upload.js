import { supabase } from "../lib/supabase.js";
const BUCKET="flame-media",MAX_BYTES=50*1024*1024;
const VIDEO_TYPES=new Set(["video/mp4","video/webm","video/quicktime"]),IMAGE_TYPES=new Set(["image/jpeg","image/png","image/webp"]);
function safeExtension(file,fallback){const ext=String(file.name.split(".").pop()||fallback).toLowerCase().replace(/[^a-z0-9]/g,"");return ext.slice(0,8)||fallback;}
export async function publishVideo({videoFile,thumbnailFile,title,description,contentType="video",ageRating="general",isPaidPromotion=false}){
 const {data:{user},error:userError}=await supabase.auth.getUser();if(userError||!user)throw new Error("Video yayınlamak için önce giriş yap.");
 const {data:controls}=await supabase.from("family_controls").select("disable_uploads").eq("child_id",user.id).maybeSingle();
 if(controls?.disable_uploads)throw new Error("Aile kontrolü video yüklemeyi kapattı.");
 if(!videoFile||!VIDEO_TYPES.has(videoFile.type))throw new Error("MP4, WebM veya MOV video dosyası seç.");
 if(videoFile.size>MAX_BYTES)throw new Error("Ücretsiz depolama sınırı nedeniyle video en fazla 50 MB olabilir.");
 if(thumbnailFile&&(!IMAGE_TYPES.has(thumbnailFile.type)||thumbnailFile.size>8*1024*1024))throw new Error("Kapak görseli JPG, PNG veya WebP olmalı ve 8 MB'ı geçmemeli.");
 const cleanTitle=String(title||"").trim().slice(0,100);if(cleanTitle.length<2)throw new Error("Video başlığı en az 2 karakter olmalı.");
 const {data:channel,error:channelError}=await supabase.from("channels").select("id").eq("owner_id",user.id).limit(1).maybeSingle();
 if(channelError||!channel)throw new Error("Kanalın bulunamadı.");
 const nonce=crypto.randomUUID(),videoPath=user.id+"/videos/"+nonce+"."+safeExtension(videoFile,"mp4");
 const {error:uploadError}=await supabase.storage.from(BUCKET).upload(videoPath,videoFile,{contentType:videoFile.type,cacheControl:"3600",upsert:false});
 if(uploadError)throw new Error("Video yüklenemedi: "+uploadError.message);
 const videoUrl=supabase.storage.from(BUCKET).getPublicUrl(videoPath).data.publicUrl;
 let thumbnailUrl=null,thumbnailPath=null;
 if(thumbnailFile){thumbnailPath=user.id+"/thumbnails/"+nonce+"."+safeExtension(thumbnailFile,"jpg");const {error}=await supabase.storage.from(BUCKET).upload(thumbnailPath,thumbnailFile,{contentType:thumbnailFile.type,cacheControl:"3600",upsert:false});if(error){await supabase.storage.from(BUCKET).remove([videoPath]);throw new Error("Kapak yüklenemedi: "+error.message);}thumbnailUrl=supabase.storage.from(BUCKET).getPublicUrl(thumbnailPath).data.publicUrl;}
 const {data:row,error:insertError}=await supabase.from("videos").insert({channel_id:channel.id,owner_id:user.id,title:cleanTitle,description:String(description||"").trim().slice(0,5000),video_url:videoUrl,thumbnail_url:thumbnailUrl,visibility:"public",content_type:contentType,age_rating:ageRating,is_paid_promotion:Boolean(isPaidPromotion),published_at:new Date().toISOString()}).select("id,title,description,video_url,thumbnail_url,owner_id,channel_id,published_at,content_type,age_rating,is_paid_promotion").single();
 if(insertError){await supabase.storage.from(BUCKET).remove([videoPath,...(thumbnailPath?[thumbnailPath]:[])]);throw new Error("Video kaydı oluşturulamadı: "+insertError.message);}
 return row;
}