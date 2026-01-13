/**
 * Extended Cloudflare environment bindings for the Melfyna app.
 * This extends the auto-generated cloudflare-env.d.ts types.
 */

declare namespace Cloudflare {
	interface Env {
		// D1 Database
		DB: D1Database;
		// R2 Bucket for media storage
		MEDIA_BUCKET: R2Bucket;
		// Environment variables
		APP_URL: string;
		BETTER_AUTH_URL: string;
		BETTER_AUTH_SECRET: string;
		R2_PUBLIC_BASE_URL?: string;
	}
}

// Also extend CloudflareEnv directly since it's defined separately
interface CloudflareEnv {
	DB: D1Database;
	MEDIA_BUCKET: R2Bucket;
	APP_URL: string;
	BETTER_AUTH_URL: string;
	BETTER_AUTH_SECRET: string;
	R2_PUBLIC_BASE_URL?: string;
}

// Re-export for convenience
export type AppEnv = Cloudflare.Env;
