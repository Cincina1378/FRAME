import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

export const SUPABASE_URL = "https://ymvengayvadnsfuzcmuc.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_CaQu_oWtVHtfODin6XlJeg_j7nxjhNL";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
