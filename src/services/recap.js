import { supabase } from "../lib/supabase.js";

const START = new Date("2027-01-01T00:00:00Z");
const END = new Date("2028-01-01T00:00:00Z");

export async function recordRecapEvent(eventType, entityId=null, metricValue=1) {
  const now=new Date();
  if(now<START||now>=END) return null;
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) return null;
  const allowed=["view","watch_time","comment","like","subscription","short_view","live_view","share","post"];
  if(!allowed.includes(eventType)) throw new Error("Geçersiz yıllık özet etkinliği.");
  const {error}=await supabase.from("recap_events").insert({
    user_id:user.id,event_type:eventType,entity_id:entityId,metric_value:Math.max(0,Math.floor(metricValue))
  });
  if(error) throw error;
}

export async function getAnnualRecap(year=2027) {
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) throw new Error("Oturum gerekli.");
  const from=year+"-01-01T00:00:00Z",to=(year+1)+"-01-01T00:00:00Z";
  const {data,error}=await supabase.from("recap_events").select("event_type,entity_id,metric_value,occurred_at")
    .eq("user_id",user.id).gte("occurred_at",from).lt("occurred_at",to);
  if(error) throw error;
  const totals={views:0,watchSeconds:0,comments:0,likes:0,subscriptions:0,shorts:0,lives:0,shares:0,posts:0};
  for(const e of data||[]){
    const key={view:"views",watch_time:"watchSeconds",comment:"comments",like:"likes",subscription:"subscriptions",short_view:"shorts",live_view:"lives",share:"shares",post:"posts"}[e.event_type];
    if(key) totals[key]+=e.metric_value;
  }
  return totals;
}
