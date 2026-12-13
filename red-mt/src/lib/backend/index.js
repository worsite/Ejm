import { createSupabaseBackend, supabaseConfigured } from './supabase.js';
import { createDemoBackend } from './demo.js';

/** Sin variables VITE_SUPABASE_* la app arranca en modo demo (claramente rotulado). */
export const backend = supabaseConfigured ? createSupabaseBackend() : createDemoBackend();
export const isDemo = backend.mode === 'demo';
