import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

export const SUPABASE_URL = "https://asjuczkjvnjsewbngakr.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_EzdG-YSj4z5CPL3gK4OCVg__Pl9UY5A";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
