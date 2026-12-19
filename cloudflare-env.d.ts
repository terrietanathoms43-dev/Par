declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    PARCELIQ_OWNER_EMAIL?: string;
    BUCKET?: R2Bucket;
  }
}
