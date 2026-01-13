import { Hono } from "hono";
import { handle } from "hono/vercel";
import { cors } from "hono/cors";
import { z } from "zod";
import { eq, and, asc } from "drizzle-orm";
import { createDb, product, productMedia, siteAssets, category, subcategory, productVariant } from "@/src/server/db";
import { createR2Service, UploadRequestSchema, ConfirmUploadSchema, buildR2Key, isAllowedMimeType, getMaxFileSize } from "@/src/server/r2";
import { createAuth } from "@/src/server/auth";
import { getCloudflareContext } from "@opennextjs/cloudflare";

// Extended env type for our app
type AppEnv = {
	DB: D1Database;
	MEDIA_BUCKET: R2Bucket;
	APP_URL: string;
	BETTER_AUTH_URL: string;
	BETTER_AUTH_SECRET: string;
	R2_PUBLIC_BASE_URL?: string;
};

type Env = {
	Bindings: AppEnv;
};

const app = new Hono<Env>().basePath("/api");

// CORS middleware
app.use("*", cors());

// Helper to get env and services
async function getServices() {
	const { env: rawEnv } = await getCloudflareContext();
	const env = rawEnv as unknown as AppEnv;
	const db = createDb(env.DB);
	const r2 = createR2Service(env.MEDIA_BUCKET, env.R2_PUBLIC_BASE_URL);
	const auth = createAuth(db, {
		BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET,
		BETTER_AUTH_URL: env.BETTER_AUTH_URL,
	});
	return { db, r2, auth, env };
}

// Auth middleware for dashboard routes
async function requireAuth(c: any): Promise<{ userId: string } | Response> {
	const { auth } = await getServices();
	const session = await auth.api.getSession({
		headers: c.req.raw.headers,
	});
	if (!session?.user) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	return { userId: session.user.id };
}

// ============================================================================
// Auth Routes (Better Auth handles these)
// ============================================================================

app.all("/auth/*", async (c) => {
	const { auth } = await getServices();
	return auth.handler(c.req.raw);
});

// ============================================================================
// Dashboard Media Routes (Protected)
// ============================================================================

// Request upload URL
app.post("/dashboard/media/upload-request", async (c) => {
	const authResult = await requireAuth(c);
	if (authResult instanceof Response) return authResult;

	const body = await c.req.json();
	const parseResult = UploadRequestSchema.safeParse(body);

	if (!parseResult.success) {
		return c.json({ error: "Invalid request", details: parseResult.error.issues }, 400);
	}

	const data = parseResult.data;

	// Validate mime type
	if (!isAllowedMimeType(data.mimeType, data.type)) {
		return c.json({ error: `Invalid mime type for ${data.type}` }, 400);
	}

	// Validate product exists if scope is product
	if (data.scope === "product") {
		if (!data.productId) {
			return c.json({ error: "productId is required for product scope" }, 400);
		}
		const { db } = await getServices();
		const productExists = await db.query.product.findFirst({
			where: eq(product.id, data.productId),
		});
		if (!productExists) {
			return c.json({ error: "Product not found" }, 404);
		}
	}

	// Generate the R2 key
	const key = buildR2Key(data);
	const { r2, env } = await getServices();

	// Build the upload URL - since we're using direct upload through our API
	const uploadUrl = `${env.APP_URL}/api/dashboard/media/upload/${encodeURIComponent(key)}`;

	return c.json({
		key,
		uploadUrl,
		method: "PUT",
		headers: {
			"Content-Type": data.mimeType,
		},
		publicUrl: r2.getPublicUrl(key),
		maxSize: getMaxFileSize(data.type),
	});
});

// Direct upload endpoint (streams to R2)
app.put("/dashboard/media/upload/:key{.+}", async (c) => {
	const authResult = await requireAuth(c);
	if (authResult instanceof Response) return authResult;

	const key = c.req.param("key");
	const contentType = c.req.header("Content-Type") || "application/octet-stream";
	const contentLength = c.req.header("Content-Length");

	const { r2 } = await getServices();

	try {
		const body = await c.req.arrayBuffer();
		await r2.upload(key, body, {
			contentType,
			contentLength: contentLength ? parseInt(contentLength) : undefined,
		});

		return c.json({ success: true, key });
	} catch (error) {
		console.error("Upload error:", error);
		return c.json({ error: "Upload failed" }, 500);
	}
});

// Confirm upload and persist metadata
app.post("/dashboard/media/confirm", async (c) => {
	const authResult = await requireAuth(c);
	if (authResult instanceof Response) return authResult;

	const body = await c.req.json();
	const parseResult = ConfirmUploadSchema.safeParse(body);

	if (!parseResult.success) {
		return c.json({ error: "Invalid request", details: parseResult.error.issues }, 400);
	}

	const data = parseResult.data;
	const { db, r2 } = await getServices();

	// Verify the object exists in R2
	const exists = await r2.exists(data.r2Key);
	if (!exists) {
		return c.json({ error: "Object not found in R2. Please upload first." }, 400);
	}

	if (data.scope === "product") {
		if (!data.productId) {
			return c.json({ error: "productId is required for product scope" }, 400);
		}

		// Get the next position
		const existingMedia = await db.query.productMedia.findMany({
			where: eq(productMedia.productId, data.productId),
			orderBy: [asc(productMedia.position)],
		});
		const nextPosition = existingMedia.length > 0
			? Math.max(...existingMedia.map(m => m.position)) + 1
			: 0;

		const id = crypto.randomUUID();
		await db.insert(productMedia).values({
			id,
			productId: data.productId,
			type: data.type,
			r2Key: data.r2Key,
			mimeType: data.mimeType,
			sizeBytes: data.sizeBytes,
			width: data.width,
			height: data.height,
			durationSeconds: data.durationSeconds,
			posterR2Key: data.posterR2Key,
			position: nextPosition,
		});

		const newMedia = await db.query.productMedia.findFirst({
			where: eq(productMedia.id, id),
		});

		return c.json({ success: true, media: newMedia });
	} else {
		// Site asset
		if (!data.assetKey) {
			return c.json({ error: "assetKey is required for site scope" }, 400);
		}

		const id = crypto.randomUUID();
		const now = new Date();

		// Upsert the site asset
		const existing = await db.query.siteAssets.findFirst({
			where: eq(siteAssets.key, data.assetKey),
		});

		if (existing) {
			// Delete old R2 object if different
			if (existing.r2Key !== data.r2Key) {
				await r2.delete(existing.r2Key);
			}

			await db.update(siteAssets)
				.set({
					type: data.type,
					r2Key: data.r2Key,
					mimeType: data.mimeType,
					sizeBytes: data.sizeBytes,
					updatedAt: now,
				})
				.where(eq(siteAssets.id, existing.id));

			const updated = await db.query.siteAssets.findFirst({
				where: eq(siteAssets.id, existing.id),
			});

			return c.json({ success: true, asset: updated });
		} else {
			await db.insert(siteAssets).values({
				id,
				key: data.assetKey,
				type: data.type,
				r2Key: data.r2Key,
				mimeType: data.mimeType,
				sizeBytes: data.sizeBytes,
				createdAt: now,
				updatedAt: now,
			});

			const newAsset = await db.query.siteAssets.findFirst({
				where: eq(siteAssets.id, id),
			});

			return c.json({ success: true, asset: newAsset });
		}
	}
});

// Delete media
app.delete("/dashboard/media", async (c) => {
	const authResult = await requireAuth(c);
	if (authResult instanceof Response) return authResult;

	const body = await c.req.json();
	const { db, r2 } = await getServices();

	if (body.productMediaId) {
		const media = await db.query.productMedia.findFirst({
			where: eq(productMedia.id, body.productMediaId),
		});

		if (!media) {
			return c.json({ error: "Media not found" }, 404);
		}

		// Delete from R2
		await r2.delete(media.r2Key);
		if (media.posterR2Key) {
			await r2.delete(media.posterR2Key);
		}

		// Delete from DB
		await db.delete(productMedia).where(eq(productMedia.id, body.productMediaId));

		return c.json({ success: true });
	} else if (body.siteAssetId) {
		const asset = await db.query.siteAssets.findFirst({
			where: eq(siteAssets.id, body.siteAssetId),
		});

		if (!asset) {
			return c.json({ error: "Asset not found" }, 404);
		}

		// Delete from R2
		await r2.delete(asset.r2Key);

		// Delete from DB
		await db.delete(siteAssets).where(eq(siteAssets.id, body.siteAssetId));

		return c.json({ success: true });
	}

	return c.json({ error: "productMediaId or siteAssetId required" }, 400);
});

// Reorder product media
app.post("/dashboard/products/:id/media/reorder", async (c) => {
	const authResult = await requireAuth(c);
	if (authResult instanceof Response) return authResult;

	const productId = c.req.param("id");
	const { mediaIds } = await c.req.json() as { mediaIds: string[] };

	if (!Array.isArray(mediaIds)) {
		return c.json({ error: "mediaIds must be an array" }, 400);
	}

	const { db } = await getServices();

	// Update positions
	for (let i = 0; i < mediaIds.length; i++) {
		await db.update(productMedia)
			.set({ position: i })
			.where(and(
				eq(productMedia.id, mediaIds[i]),
				eq(productMedia.productId, productId),
			));
	}

	return c.json({ success: true });
});

// Update site assets (hero video/poster)
app.patch("/dashboard/site-assets", async (c) => {
	const authResult = await requireAuth(c);
	if (authResult instanceof Response) return authResult;

	const body = await c.req.json();
	const { db } = await getServices();

	const results: Record<string, any> = {};

	for (const [key, value] of Object.entries(body)) {
		if (typeof value === "object" && value !== null) {
			const asset = await db.query.siteAssets.findFirst({
				where: eq(siteAssets.key, key),
			});

			if (asset) {
				await db.update(siteAssets)
					.set({ ...value, updatedAt: new Date() })
					.where(eq(siteAssets.key, key));
			}

			results[key] = await db.query.siteAssets.findFirst({
				where: eq(siteAssets.key, key),
			});
		}
	}

	return c.json({ success: true, assets: results });
});

// ============================================================================
// Dashboard Product Routes (Protected)
// ============================================================================

// List products
app.get("/dashboard/products", async (c) => {
	const authResult = await requireAuth(c);
	if (authResult instanceof Response) return authResult;

	const { db } = await getServices();
	const products = await db.query.product.findMany({
		with: {
			subcategory: {
				with: {
					category: true,
				},
			},
		},
		orderBy: [asc(product.name)],
	});

	return c.json({ products });
});

// Get single product with media
app.get("/dashboard/products/:id", async (c) => {
	const authResult = await requireAuth(c);
	if (authResult instanceof Response) return authResult;

	const id = c.req.param("id");
	const { db, r2 } = await getServices();

	const productData = await db.query.product.findFirst({
		where: eq(product.id, id),
		with: {
			subcategory: {
				with: {
					category: true,
				},
			},
		},
	});

	if (!productData) {
		return c.json({ error: "Product not found" }, 404);
	}

	const media = await db.query.productMedia.findMany({
		where: eq(productMedia.productId, id),
		orderBy: [asc(productMedia.position)],
	});

	const variants = await db.query.productVariant.findMany({
		where: eq(productVariant.productId, id),
	});

	// Add public URLs to media
	const mediaWithUrls = media.map(m => ({
		...m,
		url: r2.getPublicUrl(m.r2Key),
		posterUrl: m.posterR2Key ? r2.getPublicUrl(m.posterR2Key) : null,
	}));

	return c.json({
		product: productData,
		media: mediaWithUrls,
		variants,
	});
});

// Create product
app.post("/dashboard/products", async (c) => {
	const authResult = await requireAuth(c);
	if (authResult instanceof Response) return authResult;

	const body = await c.req.json();
	const { db } = await getServices();

	const id = crypto.randomUUID();
	const now = new Date();

	await db.insert(product).values({
		id,
		name: body.name,
		slug: body.slug || body.name.toLowerCase().replace(/\s+/g, "-"),
		description: body.description,
		subcategoryId: body.subcategoryId,
		isActive: body.isActive ?? true,
		createdAt: now,
		updatedAt: now,
	});

	const newProduct = await db.query.product.findFirst({
		where: eq(product.id, id),
	});

	return c.json({ product: newProduct }, 201);
});

// Update product
app.patch("/dashboard/products/:id", async (c) => {
	const authResult = await requireAuth(c);
	if (authResult instanceof Response) return authResult;

	const id = c.req.param("id");
	const body = await c.req.json();
	const { db } = await getServices();

	await db.update(product)
		.set({
			...body,
			updatedAt: new Date(),
		})
		.where(eq(product.id, id));

	const updated = await db.query.product.findFirst({
		where: eq(product.id, id),
	});

	return c.json({ product: updated });
});

// Delete product
app.delete("/dashboard/products/:id", async (c) => {
	const authResult = await requireAuth(c);
	if (authResult instanceof Response) return authResult;

	const id = c.req.param("id");
	const { db, r2 } = await getServices();

	// Delete all media first
	const media = await db.query.productMedia.findMany({
		where: eq(productMedia.productId, id),
	});

	const keysToDelete = media.flatMap(m =>
		m.posterR2Key ? [m.r2Key, m.posterR2Key] : [m.r2Key]
	);

	if (keysToDelete.length > 0) {
		await r2.deleteMany(keysToDelete);
	}

	// Delete product (cascades to media and variants)
	await db.delete(product).where(eq(product.id, id));

	return c.json({ success: true });
});

// ============================================================================
// Store Routes (Public)
// ============================================================================

// Get home page data
app.get("/store/home", async (c) => {
	const { db, r2 } = await getServices();

	// Get hero video asset
	const heroVideo = await db.query.siteAssets.findFirst({
		where: eq(siteAssets.key, "home.heroVideo"),
	});

	const heroPoster = await db.query.siteAssets.findFirst({
		where: eq(siteAssets.key, "home.heroPoster"),
	});

	// Get active home sections
	const sections = await db.query.homeSection.findMany({
		where: eq((await import("@/src/server/db/schema")).homeSection.isActive, true),
		orderBy: [asc((await import("@/src/server/db/schema")).homeSection.position)],
	});

	return c.json({
		hero: {
			videoUrl: heroVideo ? r2.getPublicUrl(heroVideo.r2Key) : null,
			posterUrl: heroPoster ? r2.getPublicUrl(heroPoster.r2Key) : null,
		},
		sections,
	});
});

// Get products for store
app.get("/store/products", async (c) => {
	const { db, r2 } = await getServices();

	const categorySlug = c.req.query("category");
	const subcategorySlug = c.req.query("subcategory");

	// Build query conditions
	let whereCondition = eq(product.isActive, true);

	const products = await db.query.product.findMany({
		where: whereCondition,
		with: {
			subcategory: {
				with: {
					category: true,
				},
			},
		},
	});

	// Get first media for each product and min price
	const productsWithDetails = await Promise.all(
		products.map(async (p) => {
			const firstMedia = await db.query.productMedia.findFirst({
				where: and(
					eq(productMedia.productId, p.id),
					eq(productMedia.type, "image"),
				),
				orderBy: [asc(productMedia.position)],
			});

			const variants = await db.query.productVariant.findMany({
				where: and(
					eq(productVariant.productId, p.id),
					eq(productVariant.isActive, true),
				),
			});

			const minPrice = variants.length > 0
				? Math.min(...variants.map(v => v.priceInCents))
				: null;

			const sizes = [...new Set(variants.map(v => v.size).filter(Boolean))];
			const styles = [...new Set(variants.map(v => v.style).filter(Boolean))];

			return {
				...p,
				primaryImageUrl: firstMedia ? r2.getPublicUrl(firstMedia.r2Key) : null,
				minPriceInCents: minPrice,
				sizes,
				styles,
				hasVariants: variants.length > 0,
			};
		})
	);

	return c.json({ products: productsWithDetails });
});

// Get single product for store
app.get("/store/products/:slug", async (c) => {
	const slug = c.req.param("slug");
	const { db, r2 } = await getServices();

	const productData = await db.query.product.findFirst({
		where: and(
			eq(product.slug, slug),
			eq(product.isActive, true),
		),
		with: {
			subcategory: {
				with: {
					category: true,
				},
			},
		},
	});

	if (!productData) {
		return c.json({ error: "Product not found" }, 404);
	}

	const media = await db.query.productMedia.findMany({
		where: eq(productMedia.productId, productData.id),
		orderBy: [asc(productMedia.position)],
	});

	const variants = await db.query.productVariant.findMany({
		where: and(
			eq(productVariant.productId, productData.id),
			eq(productVariant.isActive, true),
		),
	});

	const mediaWithUrls = media.map(m => ({
		...m,
		url: r2.getPublicUrl(m.r2Key),
		posterUrl: m.posterR2Key ? r2.getPublicUrl(m.posterR2Key) : null,
	}));

	return c.json({
		product: productData,
		media: mediaWithUrls,
		variants,
	});
});

// Checkout
const CheckoutSchema = z.object({
	email: z.string().email(),
	phone: z.string().optional(),
	shippingName: z.string().min(1),
	shippingAddress: z.string().min(1),
	shippingCity: z.string().min(1),
	shippingPostalCode: z.string().optional(),
	shippingCountry: z.string().min(1),
	items: z.array(z.object({
		variantId: z.string(),
		quantity: z.number().int().positive(),
	})),
	notes: z.string().optional(),
});

app.post("/store/checkout", async (c) => {
	const body = await c.req.json();
	const parseResult = CheckoutSchema.safeParse(body);

	if (!parseResult.success) {
		return c.json({ error: "Invalid request", details: parseResult.error.issues }, 400);
	}

	const data = parseResult.data;
	const { db } = await getServices();

	// Validate variants and calculate total
	let subtotal = 0;
	const orderItems: Array<{
		variantId: string;
		quantity: number;
		priceInCents: number;
		productName: string;
		variantInfo: string | null;
	}> = [];

	for (const item of data.items) {
		const variant = await db.query.productVariant.findFirst({
			where: and(
				eq(productVariant.id, item.variantId),
				eq(productVariant.isActive, true),
			),
		});

		if (!variant) {
			return c.json({ error: `Variant ${item.variantId} not found or inactive` }, 400);
		}

		if (variant.stockQuantity < item.quantity) {
			return c.json({ error: `Insufficient stock for variant ${item.variantId}` }, 400);
		}

		const productData = await db.query.product.findFirst({
			where: eq(product.id, variant.productId),
		});

		subtotal += variant.priceInCents * item.quantity;
		orderItems.push({
			variantId: item.variantId,
			quantity: item.quantity,
			priceInCents: variant.priceInCents,
			productName: productData?.name || "Unknown Product",
			variantInfo: [variant.size, variant.style].filter(Boolean).join(" / ") || null,
		});
	}

	// Create order
	const orderId = crypto.randomUUID();
	const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}`;
	const now = new Date();

	await db.insert((await import("@/src/server/db/schema")).order).values({
		id: orderId,
		orderNumber,
		status: "pending",
		customerEmail: data.email,
		customerPhone: data.phone,
		shippingName: data.shippingName,
		shippingAddress: data.shippingAddress,
		shippingCity: data.shippingCity,
		shippingPostalCode: data.shippingPostalCode,
		shippingCountry: data.shippingCountry,
		subtotalInCents: subtotal,
		shippingInCents: 0,
		totalInCents: subtotal,
		notes: data.notes,
		createdAt: now,
		updatedAt: now,
	});

	// Create order items and update stock
	for (const item of orderItems) {
		await db.insert((await import("@/src/server/db/schema")).orderItem).values({
			id: crypto.randomUUID(),
			orderId,
			productVariantId: item.variantId,
			productName: item.productName,
			variantInfo: item.variantInfo,
			quantity: item.quantity,
			priceInCents: item.priceInCents,
			createdAt: now,
		});

		// Decrease stock
		const variant = await db.query.productVariant.findFirst({
			where: eq(productVariant.id, item.variantId),
		});

		if (variant) {
			await db.update(productVariant)
				.set({ stockQuantity: variant.stockQuantity - item.quantity })
				.where(eq(productVariant.id, item.variantId));
		}
	}

	return c.json({
		success: true,
		orderNumber,
		orderId,
		totalInCents: subtotal,
	}, 201);
});

// ============================================================================
// Categories Routes
// ============================================================================

app.get("/store/categories", async (c) => {
	const { db } = await getServices();

	const categories = await db.query.category.findMany({
		with: {
			subcategories: true,
		},
		orderBy: [asc(category.position)],
	});

	return c.json({ categories });
});

// ============================================================================
// Export handlers
// ============================================================================

export const GET = handle(app);
export const POST = handle(app);
export const PUT = handle(app);
export const PATCH = handle(app);
export const DELETE = handle(app);
