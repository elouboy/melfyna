import { z } from "zod";

// ============================================================================
// Types & Validation
// ============================================================================

export const MediaScope = z.enum(["product", "site"]);
export type MediaScope = z.infer<typeof MediaScope>;

export const MediaType = z.enum(["image", "video"]);
export type MediaType = z.infer<typeof MediaType>;

export const UploadRequestSchema = z.object({
	scope: MediaScope,
	productId: z.string().optional(),
	type: MediaType,
	mimeType: z.string(),
	fileName: z.string(),
});

export type UploadRequest = z.infer<typeof UploadRequestSchema>;

export const ConfirmUploadSchema = z.object({
	scope: MediaScope,
	productId: z.string().optional(),
	type: MediaType,
	r2Key: z.string(),
	mimeType: z.string(),
	sizeBytes: z.number().int().positive(),
	width: z.number().int().positive().optional(),
	height: z.number().int().positive().optional(),
	durationSeconds: z.number().positive().optional(),
	posterR2Key: z.string().optional(),
	assetKey: z.string().optional(),
});

export type ConfirmUpload = z.infer<typeof ConfirmUploadSchema>;

// ============================================================================
// Allowed MIME types
// ============================================================================

export const ALLOWED_IMAGE_TYPES = [
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/gif",
	"image/avif",
] as const;

export const ALLOWED_VIDEO_TYPES = [
	"video/mp4",
	"video/webm",
	"video/quicktime",
] as const;

export function isAllowedMimeType(mimeType: string, type: MediaType): boolean {
	const allowed = type === "image" ? ALLOWED_IMAGE_TYPES : ALLOWED_VIDEO_TYPES;
	return (allowed as readonly string[]).includes(mimeType);
}

// ============================================================================
// Max file sizes
// ============================================================================

export const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
export const MAX_VIDEO_SIZE = 500 * 1024 * 1024; // 500MB

export function getMaxFileSize(type: MediaType): number {
	return type === "image" ? MAX_IMAGE_SIZE : MAX_VIDEO_SIZE;
}

// ============================================================================
// Key builders
// ============================================================================

function generateId(): string {
	return crypto.randomUUID();
}

function getExtension(fileName: string): string {
	const parts = fileName.split(".");
	return parts.length > 1 ? `.${parts.pop()}` : "";
}

export function buildProductMediaKey(productId: string, type: MediaType, fileName: string): string {
	const ext = getExtension(fileName);
	const id = generateId();
	return `products/${productId}/${type}s/${id}${ext}`;
}

export function buildSiteAssetKey(assetKey: string, type: MediaType, fileName: string): string {
	const ext = getExtension(fileName);
	const id = generateId();
	// e.g., "site/home.heroVideo/videos/uuid.mp4"
	return `site/${assetKey}/${type}s/${id}${ext}`;
}

export function buildR2Key(request: UploadRequest): string {
	if (request.scope === "product") {
		if (!request.productId) {
			throw new Error("productId is required for product scope");
		}
		return buildProductMediaKey(request.productId, request.type, request.fileName);
	}
	// For site scope, we use a simplified key
	return buildSiteAssetKey("asset", request.type, request.fileName);
}

// ============================================================================
// R2 Service
// ============================================================================

export class R2Service {
	constructor(
		private readonly bucket: R2Bucket,
		private readonly publicBaseUrl?: string,
	) {}

	/**
	 * Generate a signed URL for uploading a file directly to R2.
	 * Note: Cloudflare Workers R2 bindings don't have built-in presigned URLs,
	 * so we use a custom signed URL approach with HMAC.
	 *
	 * For simplicity in v1, we'll return the object key and let the API
	 * handle the actual upload streaming.
	 */
	async createUploadUrl(key: string, mimeType: string): Promise<{
		key: string;
		method: "PUT";
	}> {
		// In Cloudflare Workers, we can't generate presigned URLs the same way as AWS S3.
		// Instead, we'll have the client upload through our API which will stream to R2.
		return {
			key,
			method: "PUT",
		};
	}

	/**
	 * Upload a file directly to R2
	 */
	async upload(key: string, body: ArrayBuffer | ReadableStream, options: {
		contentType: string;
		contentLength?: number;
	}): Promise<R2Object> {
		return await this.bucket.put(key, body, {
			httpMetadata: {
				contentType: options.contentType,
			},
		});
	}

	/**
	 * Get the public URL for an object
	 */
	getPublicUrl(key: string): string | null {
		if (!this.publicBaseUrl) {
			return null;
		}
		const baseUrl = this.publicBaseUrl.endsWith("/")
			? this.publicBaseUrl.slice(0, -1)
			: this.publicBaseUrl;
		return `${baseUrl}/${key}`;
	}

	/**
	 * Get an object from R2
	 */
	async get(key: string): Promise<R2ObjectBody | null> {
		return await this.bucket.get(key);
	}

	/**
	 * Check if an object exists
	 */
	async exists(key: string): Promise<boolean> {
		const head = await this.bucket.head(key);
		return head !== null;
	}

	/**
	 * Delete an object from R2
	 */
	async delete(key: string): Promise<void> {
		await this.bucket.delete(key);
	}

	/**
	 * Delete multiple objects from R2
	 */
	async deleteMany(keys: string[]): Promise<void> {
		if (keys.length === 0) return;
		await this.bucket.delete(keys);
	}

	/**
	 * List objects with a prefix
	 */
	async list(prefix: string, options?: {
		limit?: number;
		cursor?: string;
	}): Promise<R2Objects> {
		return await this.bucket.list({
			prefix,
			limit: options?.limit ?? 100,
			cursor: options?.cursor,
		});
	}
}

export function createR2Service(bucket: R2Bucket, publicBaseUrl?: string): R2Service {
	return new R2Service(bucket, publicBaseUrl);
}
