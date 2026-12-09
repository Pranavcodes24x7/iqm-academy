/*
 * IQM Academy — runtime configuration.
 * Leave SUPABASE_URL / SUPABASE_ANON_KEY empty to run in demo mode (data in this browser only).
 * The anon key is safe to ship to the browser: all access is enforced by Row Level Security.
 * NEVER put the service_role key or an LLM API key in this file.
 */
window.IQM = window.IQM || {};
window.IQM.config = {
  SUPABASE_URL: 'https://wlsfczjoixkpzybzwilt.supabase.co',          // e.g. 'https://abcd1234.supabase.co'
  SUPABASE_ANON_KEY: 'sb_publishable_7vaBnukRIzV8RliCzigrUQ_gRLrkylD',     // Project Settings → API → anon public key
  ALLOWED_EMAIL_DOMAINS: [], // empty = any email can sign up (demo). Set ['iqm.com'] to restrict; also update app_settings in the database
  SSO_PROVIDER: '',            // 'azure' (Microsoft Entra ID) or 'google' once configured in Supabase Auth; '' hides the SSO button
  AI_QUIZ_FUNCTION: 'ai-quiz',
  AI_ASSISTANT_FUNCTION: 'ai-assistant',
  AI_COVER_FUNCTION: 'ai-cover',  // AI course-card images (needs OPENAI_API_KEY on the function)
};
