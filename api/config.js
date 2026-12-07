// Public settings the sign-in page needs. The anon key is designed to be public.
import { send } from './_lib.js';
export default function handler(req, res) { send(res, 200, { supabaseUrl: process.env.SUPABASE_URL || '', supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '' }) }
