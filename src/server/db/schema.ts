import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { relations } from "drizzle-orm";

// ============================================================================
// Auth Tables (Better Auth)
// ============================================================================

export const user = sqliteTable("user", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	email: text("email").notNull().unique(),
	emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
	image: text("image"),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});

export const session = sqliteTable("session", {
	id: text("id").primaryKey(),
	expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
	token: text("token").notNull().unique(),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
	ipAddress: text("ip_address"),
	userAgent: text("user_agent"),
	userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
});

export const account = sqliteTable("account", {
	id: text("id").primaryKey(),
	accountId: text("account_id").notNull(),
	providerId: text("provider_id").notNull(),
	userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
	accessToken: text("access_token"),
	refreshToken: text("refresh_token"),
	idToken: text("id_token"),
	accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp" }),
	refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp" }),
	scope: text("scope"),
	password: text("password"),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});

export const verification = sqliteTable("verification", {
	id: text("id").primaryKey(),
	identifier: text("identifier").notNull(),
	value: text("value").notNull(),
	expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
	createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
	updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

// ============================================================================
// Category Tables
// ============================================================================

export const category = sqliteTable("category", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	slug: text("slug").notNull().unique(),
	description: text("description"),
	position: integer("position").notNull().default(0),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});

export const subcategory = sqliteTable("subcategory", {
	id: text("id").primaryKey(),
	categoryId: text("category_id").notNull().references(() => category.id, { onDelete: "cascade" }),
	name: text("name").notNull(),
	slug: text("slug").notNull(),
	description: text("description"),
	position: integer("position").notNull().default(0),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
}, (table) => [
	uniqueIndex("subcategory_category_slug_idx").on(table.categoryId, table.slug),
]);

// ============================================================================
// Product Tables
// ============================================================================

export const product = sqliteTable("product", {
	id: text("id").primaryKey(),
	subcategoryId: text("subcategory_id").references(() => subcategory.id, { onDelete: "set null" }),
	name: text("name").notNull(),
	slug: text("slug").notNull().unique(),
	description: text("description"),
	isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
}, (table) => [
	index("product_subcategory_idx").on(table.subcategoryId),
	index("product_is_active_idx").on(table.isActive),
]);

export const productVariant = sqliteTable("product_variant", {
	id: text("id").primaryKey(),
	productId: text("product_id").notNull().references(() => product.id, { onDelete: "cascade" }),
	sku: text("sku").notNull().unique(),
	size: text("size"),
	style: text("style"),
	priceInCents: integer("price_in_cents").notNull(),
	compareAtPriceInCents: integer("compare_at_price_in_cents"),
	stockQuantity: integer("stock_quantity").notNull().default(0),
	isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
}, (table) => [
	index("variant_product_idx").on(table.productId),
]);

// ============================================================================
// Media Tables (R2)
// ============================================================================

export const productMedia = sqliteTable("product_media", {
	id: text("id").primaryKey(),
	productId: text("product_id").notNull().references(() => product.id, { onDelete: "cascade" }),
	type: text("type", { enum: ["image", "video"] }).notNull(),
	r2Key: text("r2_key").notNull(),
	mimeType: text("mime_type").notNull(),
	sizeBytes: integer("size_bytes").notNull(),
	width: integer("width"),
	height: integer("height"),
	durationSeconds: integer("duration_seconds"),
	posterR2Key: text("poster_r2_key"),
	position: integer("position").notNull().default(0),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
}, (table) => [
	index("product_media_product_idx").on(table.productId),
	index("product_media_position_idx").on(table.productId, table.position),
]);

export const siteAssets = sqliteTable("site_assets", {
	id: text("id").primaryKey(),
	key: text("key").notNull().unique(),
	type: text("type", { enum: ["image", "video"] }).notNull(),
	r2Key: text("r2_key").notNull(),
	mimeType: text("mime_type").notNull(),
	sizeBytes: integer("size_bytes").notNull(),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});

// ============================================================================
// Home Page Sections
// ============================================================================

export const homeSection = sqliteTable("home_section", {
	id: text("id").primaryKey(),
	type: text("type", { enum: ["banner", "products", "categories"] }).notNull(),
	title: text("title"),
	subtitle: text("subtitle"),
	position: integer("position").notNull().default(0),
	isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
	config: text("config", { mode: "json" }),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
}, (table) => [
	index("home_section_position_idx").on(table.position),
]);

// ============================================================================
// Orders (Guest Checkout)
// ============================================================================

export const order = sqliteTable("order", {
	id: text("id").primaryKey(),
	orderNumber: text("order_number").notNull().unique(),
	status: text("status", { enum: ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"] }).notNull().default("pending"),
	customerEmail: text("customer_email").notNull(),
	customerPhone: text("customer_phone"),
	shippingName: text("shipping_name").notNull(),
	shippingAddress: text("shipping_address").notNull(),
	shippingCity: text("shipping_city").notNull(),
	shippingPostalCode: text("shipping_postal_code"),
	shippingCountry: text("shipping_country").notNull(),
	subtotalInCents: integer("subtotal_in_cents").notNull(),
	shippingInCents: integer("shipping_in_cents").notNull().default(0),
	totalInCents: integer("total_in_cents").notNull(),
	notes: text("notes"),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
}, (table) => [
	index("order_status_idx").on(table.status),
	index("order_email_idx").on(table.customerEmail),
]);

export const orderItem = sqliteTable("order_item", {
	id: text("id").primaryKey(),
	orderId: text("order_id").notNull().references(() => order.id, { onDelete: "cascade" }),
	productVariantId: text("product_variant_id").notNull().references(() => productVariant.id),
	productName: text("product_name").notNull(),
	variantInfo: text("variant_info"),
	quantity: integer("quantity").notNull(),
	priceInCents: integer("price_in_cents").notNull(),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
}, (table) => [
	index("order_item_order_idx").on(table.orderId),
]);

// ============================================================================
// Inventory Tracking
// ============================================================================

export const inventoryLog = sqliteTable("inventory_log", {
	id: text("id").primaryKey(),
	productVariantId: text("product_variant_id").notNull().references(() => productVariant.id, { onDelete: "cascade" }),
	changeAmount: integer("change_amount").notNull(),
	reason: text("reason", { enum: ["order", "restock", "adjustment", "return"] }).notNull(),
	referenceId: text("reference_id"),
	notes: text("notes"),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
	createdBy: text("created_by").references(() => user.id),
}, (table) => [
	index("inventory_log_variant_idx").on(table.productVariantId),
	index("inventory_log_created_idx").on(table.createdAt),
]);

// ============================================================================
// Relations
// ============================================================================

export const userRelations = relations(user, ({ many }) => ({
	sessions: many(session),
	accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
	user: one(user, {
		fields: [session.userId],
		references: [user.id],
	}),
}));

export const accountRelations = relations(account, ({ one }) => ({
	user: one(user, {
		fields: [account.userId],
		references: [user.id],
	}),
}));

export const categoryRelations = relations(category, ({ many }) => ({
	subcategories: many(subcategory),
}));

export const subcategoryRelations = relations(subcategory, ({ one, many }) => ({
	category: one(category, {
		fields: [subcategory.categoryId],
		references: [category.id],
	}),
	products: many(product),
}));

export const productRelations = relations(product, ({ one, many }) => ({
	subcategory: one(subcategory, {
		fields: [product.subcategoryId],
		references: [subcategory.id],
	}),
	variants: many(productVariant),
	media: many(productMedia),
}));

export const productVariantRelations = relations(productVariant, ({ one, many }) => ({
	product: one(product, {
		fields: [productVariant.productId],
		references: [product.id],
	}),
	orderItems: many(orderItem),
	inventoryLogs: many(inventoryLog),
}));

export const productMediaRelations = relations(productMedia, ({ one }) => ({
	product: one(product, {
		fields: [productMedia.productId],
		references: [product.id],
	}),
}));

export const orderRelations = relations(order, ({ many }) => ({
	items: many(orderItem),
}));

export const orderItemRelations = relations(orderItem, ({ one }) => ({
	order: one(order, {
		fields: [orderItem.orderId],
		references: [order.id],
	}),
	variant: one(productVariant, {
		fields: [orderItem.productVariantId],
		references: [productVariant.id],
	}),
}));

export const inventoryLogRelations = relations(inventoryLog, ({ one }) => ({
	variant: one(productVariant, {
		fields: [inventoryLog.productVariantId],
		references: [productVariant.id],
	}),
	createdByUser: one(user, {
		fields: [inventoryLog.createdBy],
		references: [user.id],
	}),
}));

// ============================================================================
// Type Exports
// ============================================================================

export type User = typeof user.$inferSelect;
export type NewUser = typeof user.$inferInsert;

export type Session = typeof session.$inferSelect;
export type NewSession = typeof session.$inferInsert;

export type Category = typeof category.$inferSelect;
export type NewCategory = typeof category.$inferInsert;

export type Subcategory = typeof subcategory.$inferSelect;
export type NewSubcategory = typeof subcategory.$inferInsert;

export type Product = typeof product.$inferSelect;
export type NewProduct = typeof product.$inferInsert;

export type ProductVariant = typeof productVariant.$inferSelect;
export type NewProductVariant = typeof productVariant.$inferInsert;

export type ProductMedia = typeof productMedia.$inferSelect;
export type NewProductMedia = typeof productMedia.$inferInsert;

export type SiteAsset = typeof siteAssets.$inferSelect;
export type NewSiteAsset = typeof siteAssets.$inferInsert;

export type HomeSection = typeof homeSection.$inferSelect;
export type NewHomeSection = typeof homeSection.$inferInsert;

export type Order = typeof order.$inferSelect;
export type NewOrder = typeof order.$inferInsert;

export type OrderItem = typeof orderItem.$inferSelect;
export type NewOrderItem = typeof orderItem.$inferInsert;

export type InventoryLog = typeof inventoryLog.$inferSelect;
export type NewInventoryLog = typeof inventoryLog.$inferInsert;
