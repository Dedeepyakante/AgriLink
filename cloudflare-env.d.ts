declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    SUPABASE_URL?: string;
    TURNSTILE_SITE_KEY?: string;
    TURNSTILE_SECRET_KEY?: string;
    SUPABASE_PUBLISHABLE_KEY?: string;
    ADMIN_EMAILS?: string;
    SITE_ORIGIN?: string;
    AGMARKNET_API_KEY?: string;
    BUCKET?: R2Bucket;
  }
}
