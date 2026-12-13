import { supabase } from "../lib/supabase.js";
const bucket="flame-media";
export async function publishStory(file,caption=""){
 const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Hikâye paylaşmak için giriş yap.");
 if(!file||!["image/jpeg","image/png","image/webp","video/mp4","video/webm","video/quicktime"].includes(file.type))throw new Error("Desteklenmeyen hikâye dosyası.");
 const ext=(file.name.split(".").pop()||"bin").toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,8);
 const path=user.id+"/stories/"+crypto.randomUUID()+"."+ext;
 const {error:uploadError}=await supabase.storage.from(bucket).upload(path,file,{contentType:file.type,upsert:false});
 if(uploadError)throw uploadError;
 const url=supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
 const {data,error}=await supabase.from("stories").insert({owner_id:user.id,media_url:url,media_type:file.type.startsWith("video/")?"video":"image",caption:String(caption).slice(0,300)}).select("*").single();
 if(error){await supabase.storage.from(bucket).remove([path]);throw error;}return data;
}
export async function listActiveStories(limit=60){
 const {data,error}=await supabase.from("stories").select("*").gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false}).limit(limit);
 if(error)throw error;return data||[];
}