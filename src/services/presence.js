import { supabase } from "../lib/supabase.js";

let heartbeatTimer;

export async function sendPresenceHeartbeat() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || document.visibilityState !== "visible") return;
  await supabase.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", user.id);
}

export function startPresence() {
  stopPresence();
  const tick = () => { if (document.visibilityState === "visible") sendPresenceHeartbeat().catch(() => {}); };
  tick();
  heartbeatTimer = window.setInterval(tick, 60_000);
  document.addEventListener("visibilitychange", tick);
  window.addEventListener("focus", tick);
}

export function stopPresence() {
  if (heartbeatTimer) window.clearInterval(heartbeatTimer);
  heartbeatTimer = undefined;
  document.removeEventListener("visibilitychange", sendPresenceHeartbeat);
  window.removeEventListener("focus", sendPresenceHeartbeat);
}
