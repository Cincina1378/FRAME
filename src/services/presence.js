import { supabase } from "../lib/supabase.js";

let heartbeatTimer;
let heartbeatHandler;
let running = false;

export async function sendPresenceHeartbeat() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || document.visibilityState !== "visible") return;
  const { error } = await supabase.from("user_presence").upsert({
    user_id: user.id,
    last_seen_at: new Date().toISOString()
  }, { onConflict: "user_id" });
  if (error) throw error;
}

export function startPresence() {
  if (running) return;
  running = true;
  heartbeatHandler = () => {
    if (document.visibilityState === "visible") sendPresenceHeartbeat().catch(() => {});
  };
  heartbeatHandler();
  heartbeatTimer = window.setInterval(heartbeatHandler, 60_000);
  document.addEventListener("visibilitychange", heartbeatHandler);
  window.addEventListener("focus", heartbeatHandler);
}

export function stopPresence() {
  if (heartbeatTimer) window.clearInterval(heartbeatTimer);
  heartbeatTimer = undefined;
  if (heartbeatHandler) {
    document.removeEventListener("visibilitychange", heartbeatHandler);
    window.removeEventListener("focus", heartbeatHandler);
  }
  heartbeatHandler = undefined;
  running = false;
}
