import { createClient } from "@supabase/supabase-js";

const url = "https://ikysfbytsfblrllvprma.supabase.co";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!key) {
  throw new Error("Supabase publishable key is missing. Check .env.local.");
}

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
