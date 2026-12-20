declare namespace Cloudflare {
  interface Env {
    PARCELIQ_STAFF_URL?: string;
    PARCELIQ_STAFF_PUBLISHABLE_KEY?: string;
    PARCELIQ_STAFF_OWNER_ID?: string;
    PARCELIQ_STANDALONE?: string;
    DB?: D1Database;
    PARCELIQ_OWNER_EMAIL?: string;
    BUCKET?: R2Bucket;
  }
}
