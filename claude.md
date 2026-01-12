# claude.md — Mini E-commerce (Next.js on Cloudflare + R2 Media)

You are Claude Code working inside a **Next.js (App Router)** project deployed on **Cloudflare**.
Stack: **Better Auth** (backoffice auth), **Drizzle ORM**, **Cloudflare D1 (SQLite)**, **Hono** (API routes), **Cloudflare R2** (ALL images & videos).

Project route groups:
- `(auth)` → backoffice login/register
- `(dashboard)` → backoffice (orders, inventory, categories/subcategories, products, home page sections)
- `(ecomm)` → storefront (home w/ hero video + product cards w/ sizes/styles, checkout address)

Your job: implement missing features end-to-end: DB schema, API, and UI, with correct Cloudflare compatibility.

---

## 0) Golden rules

- Use **App Router** (`app/`) only.
- Use **Hono** for API under `app/api/**/route.ts` (single router recommended).
- Use **Drizzle + D1** for persistence. Money stored as **integer cents**.
- Backoffice requires **Better Auth** session. `(dashboard)` must be protected.
- Storefront checkout is **guest** (no account needed).
- **All media (images/videos) are stored in R2**:
  - Never store uploaded files in D1.
  - D1 stores only **object keys + metadata** (and optional public URLs).
- Validate inputs with **Zod** in API + forms.
- Cloudflare runtime: avoid Node-only APIs.

---

## 1) Cloudflare bindings & env

### `wrangler.toml` bindings (expected)
- D1 binding: `DB`
- R2 bucket binding: `MEDIA_BUCKET` (name can differ; keep consistent in code)

### Env vars
- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_URL` (prod URL)
- `APP_URL`

Optional (if using signed uploads):
- `R2_PUBLIC_BASE_URL` (if using a public custom domain for R2 objects)
- `R2_SIGNED_URL_TTL_SECONDS` (default 3600)

---

## 2) Media strategy (R2)

You must support:
- Product images (gallery)
- Product videos (optional)
- Storefront hero video (homepage)
- Potentially thumbnails / posters

### Storage approach
- Store only **R2 object keys** in D1:
  - example: `products/{productId}/images/{uuid}.jpg`
  - example: `hero/{uuid}.mp4`

### Access approach (choose one, implement it cleanly)
**Option A — Public R2 via custom domain (simple)**
- Objects are publicly readable (bucket policy + custom domain).
- Store `publicUrl` or derive it from `R2_PUBLIC_BASE_URL + key`.

**Option B — Private R2 + signed URLs (recommended for backoffice uploads)**
- Objects private; API issues signed URLs for viewing/download.
- Store only `key` + metadata; storefront requests a signed URL when needed (can cache).

For v1, you can do:
- Public for storefront assets (hero video + product media), and still upload via signed PUT.

---

## 3) Required DB tables (media-aware)

### `product_media`
- `id`, `productId`
- `type` ("image" | "video")
- `r2Key` (string, required)
- `mimeType` (string)
- `sizeBytes` (int)
- `width?`, `height?`, `durationSeconds?`
- `posterR2Key?` (for video poster)
- `position` (int)
- `createdAt`

### `site_assets` (for global homepage hero video, etc.)
- `id`
- `key` (unique logical name, e.g. `"home.heroVideo"`, `"home.heroPoster"`)
- `type` ("image" | "video")
- `r2Key`
- `mimeType`, `sizeBytes`
- `createdAt`, `updatedAt`

> Alternatively, hero video can be managed via `home_sections` as a “banner” section with a video item, but `site_assets` is simpler for a fixed hero.

---

## 4) R2 upload flow (must implement)

### Backoffice: upload media
Implement a 2-step flow (best practice):

1) **Request upload**
- `POST /api/dashboard/media/upload-request`
- body: `{ scope: "product"|"site", productId?, type: "image"|"video", mimeType, fileName }`
- returns:
  - `key` (the R2 object key to upload to)
  - `uploadUrl` (signed URL for PUT)
  - `headers` (if needed)
  - `publicUrl?` (if public domain is used)

2) **Client uploads to R2 directly**
- Use `fetch(uploadUrl, { method:"PUT", body:file, headers:{ "Content-Type": mimeType } })`

3) **Confirm upload + persist metadata**
- `POST /api/dashboard/media/confirm`
- body: `{ scope, productId?, type, r2Key:key, mimeType, sizeBytes, width?, height?, durationSeconds?, posterR2Key? }`
- Creates row in `product_media` OR updates `site_assets`.

### Delete media
- `DELETE /api/dashboard/media`
- body: `{ scope, id }` OR `{ productMediaId }`
- Deletes DB row and removes the R2 object key.

**Important**
- Validate mime types (allowlist).
- Limit sizes (especially video).
- Enforce auth on all dashboard media routes.

---

## 5) Serving media to storefront

### If public URLs
- Storefront reads `publicUrl` or derives it.
- Product list endpoint includes `primaryMediaUrl`.

### If signed URLs
- Storefront uses:
  - `GET /api/store/media-url?key=...`
  - returns `{ url, expiresAt }`
- For lists, either:
  - include signed URLs in product list response (costly), or
  - return keys and the frontend resolves them lazily.

For v1 simplicity:
- **Use public domain for product images + hero video**, and keep uploads signed PUT.

---

## 6) API endpoints to add (R2-specific)

### Dashboard (protected)
- `POST /api/dashboard/media/upload-request`
- `POST /api/dashboard/media/confirm`
- `DELETE /api/dashboard/media`
- `POST /api/dashboard/products/:id/media/reorder`
- `PATCH /api/dashboard/site-assets` (set hero video/poster keys)

### Store (public)
- `GET /api/store/home`
  - returns hero video URL (or key) + home sections
- `GET /api/store/products`
  - returns products + primary image URL + min price + available sizes/styles
- `POST /api/store/checkout`

---

## 7) UI changes required

### Dashboard — Products
- Media manager:
  - Upload image/video (file input)
  - Show thumbnails (image) and playable preview (video)
  - Reorder by drag/drop or up/down buttons
  - Delete media

### Dashboard — Home page sections
- If hero is a global asset:
  - A field to upload/select hero video (and optional poster)
- If hero is a section:
  - “Banner” section supports a video asset item.

### Storefront
- Hero video uses `<video autoplay muted loop playsInline>` with a poster for performance.
- Product cards show the first image from `product_media`.

---

## 8) Implementation plan (updated)

1) **Add R2 bindings** in `wrangler.toml` and env docs.
2) **Update Drizzle schema**: `product_media`, `site_assets` (+ indexes).
3) **Implement R2 service** (`src/server/r2.ts`):
   - key builders
   - signed upload URL generation (PUT)
   - delete object
4) **Implement Hono routes** for upload-request/confirm/delete.
5) **Build dashboard UI** for media upload & management.
6) **Update storefront API** to return media URLs (public) or keys (signed-url strategy).
7) **Finalize hero video**: stored in `site_assets` and rendered on `(ecomm)` home.

---

## 9) Definition of done (media)

- Admin can upload product images/videos → stored in R2 + recorded in D1.
- Admin can upload hero video (and poster) → stored in R2 + stored in D1.
- Storefront renders hero video from R2 and product cards show images from R2.
- Deleting media removes it from R2 and D1.

---

## 10) What NOT to do

- Don’t store blobs in D1.
- Don’t rely on local filesystem for uploads.
- Don’t make media upload go through Next.js server memory; always direct-to-R2 via signed PUT.

---

## 11) Immediate next tasks for you (Claude)

1) Add `product_media` + `site_assets` to Drizzle schema and migrate D1.
2) Implement `upload-request` → signed PUT URL generation for R2.
3) Implement `confirm` route to persist metadata and link to product/site asset.
4) Build product media UI in `(dashboard)/products` and wire it to the upload flow.
5) Update `(ecomm)` home to use hero video from `site_assets`.
