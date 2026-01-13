"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Upload, Trash2, GripVertical, Play } from "lucide-react";

type MediaItem = {
	id: string;
	type: "image" | "video";
	r2Key: string;
	url: string | null;
	posterUrl: string | null;
	mimeType: string;
	sizeBytes: number;
	position: number;
};

type Product = {
	id: string;
	name: string;
	slug: string;
	description: string | null;
	isActive: boolean;
};

type Variant = {
	id: string;
	sku: string;
	size: string | null;
	style: string | null;
	priceInCents: number;
	stockQuantity: number;
	isActive: boolean;
};

export default function ProductDetailPage() {
	const params = useParams();
	const router = useRouter();
	const productId = params.id as string;

	const [product, setProduct] = useState<Product | null>(null);
	const [media, setMedia] = useState<MediaItem[]>([]);
	const [variants, setVariants] = useState<Variant[]>([]);
	const [loading, setLoading] = useState(true);
	const [uploading, setUploading] = useState(false);
	const [uploadProgress, setUploadProgress] = useState<string>("");

	const fetchProduct = useCallback(async () => {
		try {
			const res = await fetch(`/api/dashboard/products/${productId}`);
			const data = (await res.json()) as {
				product?: Product;
				media?: MediaItem[];
				variants?: Variant[];
			};
			setProduct(data.product || null);
			setMedia(data.media || []);
			setVariants(data.variants || []);
		} catch (error) {
			console.error("Failed to fetch product:", error);
		} finally {
			setLoading(false);
		}
	}, [productId]);

	useEffect(() => {
		fetchProduct();
	}, [fetchProduct]);

	async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
		const files = e.target.files;
		if (!files || files.length === 0) return;

		setUploading(true);
		setUploadProgress("Preparing upload...");

		try {
			for (let i = 0; i < files.length; i++) {
				const file = files[i];
				const isVideo = file.type.startsWith("video/");
				const type = isVideo ? "video" : "image";

				setUploadProgress(`Uploading ${i + 1}/${files.length}: ${file.name}`);

				// 1. Request upload URL
				const uploadRequestRes = await fetch("/api/dashboard/media/upload-request", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						scope: "product",
						productId,
						type,
						mimeType: file.type,
						fileName: file.name,
					}),
				});

				if (!uploadRequestRes.ok) {
					const errorData = (await uploadRequestRes.json()) as { error?: string };
					throw new Error(errorData.error || "Failed to get upload URL");
				}

				const { key, uploadUrl } = (await uploadRequestRes.json()) as { key: string; uploadUrl: string };

				// 2. Upload file directly
				const uploadRes = await fetch(uploadUrl, {
					method: "PUT",
					headers: { "Content-Type": file.type },
					body: file,
				});

				if (!uploadRes.ok) {
					throw new Error("Failed to upload file");
				}

				// 3. Confirm upload
				const confirmRes = await fetch("/api/dashboard/media/confirm", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						scope: "product",
						productId,
						type,
						r2Key: key,
						mimeType: file.type,
						sizeBytes: file.size,
					}),
				});

				if (!confirmRes.ok) {
					throw new Error("Failed to confirm upload");
				}
			}

			setUploadProgress("Upload complete!");
			fetchProduct();
		} catch (error) {
			console.error("Upload error:", error);
			setUploadProgress(`Error: ${error instanceof Error ? error.message : "Upload failed"}`);
		} finally {
			setUploading(false);
			setTimeout(() => setUploadProgress(""), 3000);
		}

		// Reset file input
		e.target.value = "";
	}

	async function handleDeleteMedia(mediaId: string) {
		if (!confirm("Are you sure you want to delete this media?")) return;

		try {
			await fetch("/api/dashboard/media", {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ productMediaId: mediaId }),
			});
			fetchProduct();
		} catch (error) {
			console.error("Failed to delete media:", error);
		}
	}

	async function handleReorder(draggedId: string, targetId: string) {
		const draggedIndex = media.findIndex((m) => m.id === draggedId);
		const targetIndex = media.findIndex((m) => m.id === targetId);

		if (draggedIndex === -1 || targetIndex === -1) return;

		const newMedia = [...media];
		const [dragged] = newMedia.splice(draggedIndex, 1);
		newMedia.splice(targetIndex, 0, dragged);

		setMedia(newMedia);

		try {
			await fetch(`/api/dashboard/products/${productId}/media/reorder`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ mediaIds: newMedia.map((m) => m.id) }),
			});
		} catch (error) {
			console.error("Failed to reorder:", error);
			fetchProduct();
		}
	}

	async function handleUpdateProduct(updates: Partial<Product>) {
		try {
			await fetch(`/api/dashboard/products/${productId}`, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(updates),
			});
			fetchProduct();
		} catch (error) {
			console.error("Failed to update product:", error);
		}
	}

	if (loading) {
		return <div className="flex items-center justify-center p-8">Loading...</div>;
	}

	if (!product) {
		return (
			<div className="flex flex-col items-center justify-center p-8">
				<p className="text-muted-foreground mb-4">Product not found</p>
				<Link href="/dashboard/products">
					<Button variant="outline">
						<ArrowLeft className="mr-2 h-4 w-4" />
						Back to Products
					</Button>
				</Link>
			</div>
		);
	}

	return (
		<div className="space-y-6">
			<div className="flex items-center gap-4">
				<Link href="/dashboard/products">
					<Button variant="ghost" size="icon">
						<ArrowLeft className="h-4 w-4" />
					</Button>
				</Link>
				<h1 className="text-2xl font-bold">{product.name}</h1>
			</div>

			<div className="grid gap-6 md:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Product Details</CardTitle>
					</CardHeader>
					<CardContent className="space-y-4">
						<div>
							<label className="text-sm font-medium">Name</label>
							<input
								type="text"
								value={product.name}
								onChange={(e) =>
									setProduct({ ...product, name: e.target.value })
								}
								onBlur={() => handleUpdateProduct({ name: product.name })}
								className="mt-1 w-full rounded-md border px-3 py-2"
							/>
						</div>
						<div>
							<label className="text-sm font-medium">Slug</label>
							<input
								type="text"
								value={product.slug}
								onChange={(e) =>
									setProduct({ ...product, slug: e.target.value })
								}
								onBlur={() => handleUpdateProduct({ slug: product.slug })}
								className="mt-1 w-full rounded-md border px-3 py-2"
							/>
						</div>
						<div>
							<label className="text-sm font-medium">Description</label>
							<textarea
								value={product.description || ""}
								onChange={(e) =>
									setProduct({ ...product, description: e.target.value })
								}
								onBlur={() =>
									handleUpdateProduct({ description: product.description })
								}
								className="mt-1 w-full rounded-md border px-3 py-2"
								rows={3}
							/>
						</div>
						<div className="flex items-center gap-2">
							<input
								type="checkbox"
								id="isActive"
								checked={product.isActive}
								onChange={(e) => {
									setProduct({ ...product, isActive: e.target.checked });
									handleUpdateProduct({ isActive: e.target.checked });
								}}
								className="rounded"
							/>
							<label htmlFor="isActive" className="text-sm font-medium">
								Active
							</label>
						</div>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Variants ({variants.length})</CardTitle>
					</CardHeader>
					<CardContent>
						{variants.length === 0 ? (
							<p className="text-muted-foreground text-center py-4">
								No variants yet.
							</p>
						) : (
							<div className="space-y-2">
								{variants.map((variant) => (
									<div
										key={variant.id}
										className="flex items-center justify-between rounded border p-2"
									>
										<div>
											<div className="font-medium">
												{variant.size || "-"} / {variant.style || "-"}
											</div>
											<div className="text-sm text-muted-foreground">
												SKU: {variant.sku} | Stock: {variant.stockQuantity} |{" "}
												${(variant.priceInCents / 100).toFixed(2)}
											</div>
										</div>
									</div>
								))}
							</div>
						)}
					</CardContent>
				</Card>
			</div>

			<Card>
				<CardHeader className="flex flex-row items-center justify-between">
					<CardTitle>Media ({media.length})</CardTitle>
					<div className="flex items-center gap-2">
						{uploadProgress && (
							<span className="text-sm text-muted-foreground">
								{uploadProgress}
							</span>
						)}
						<label>
							<input
								type="file"
								accept="image/*,video/*"
								multiple
								onChange={handleFileUpload}
								disabled={uploading}
								className="hidden"
							/>
							<Button asChild disabled={uploading}>
								<span>
									<Upload className="mr-2 h-4 w-4" />
									{uploading ? "Uploading..." : "Upload Media"}
								</span>
							</Button>
						</label>
					</div>
				</CardHeader>
				<CardContent>
					{media.length === 0 ? (
						<div className="text-center py-8">
							<p className="text-muted-foreground mb-4">
								No media yet. Upload images or videos above.
							</p>
						</div>
					) : (
						<div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
							{media.map((item, index) => (
								<div
									key={item.id}
									className="group relative aspect-square overflow-hidden rounded-lg border bg-muted"
									draggable
									onDragStart={(e) => e.dataTransfer.setData("text/plain", item.id)}
									onDragOver={(e) => e.preventDefault()}
									onDrop={(e) => {
										e.preventDefault();
										const draggedId = e.dataTransfer.getData("text/plain");
										if (draggedId !== item.id) {
											handleReorder(draggedId, item.id);
										}
									}}
								>
									{item.type === "image" ? (
										item.url ? (
											<img
												src={item.url}
												alt={`Media ${index + 1}`}
												className="h-full w-full object-cover"
											/>
										) : (
											<div className="flex h-full items-center justify-center text-muted-foreground">
												No URL
											</div>
										)
									) : (
										<div className="relative h-full w-full">
											{item.posterUrl ? (
												<img
													src={item.posterUrl}
													alt={`Video ${index + 1}`}
													className="h-full w-full object-cover"
												/>
											) : (
												<div className="flex h-full items-center justify-center bg-black/10">
													<Play className="h-8 w-8 text-muted-foreground" />
												</div>
											)}
											<div className="absolute inset-0 flex items-center justify-center">
												<Play className="h-12 w-12 text-white drop-shadow-lg" />
											</div>
										</div>
									)}
									<div className="absolute left-2 top-2 cursor-grab opacity-0 transition-opacity group-hover:opacity-100">
										<GripVertical className="h-5 w-5 text-white drop-shadow-lg" />
									</div>
									<div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/50 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100">
										<div className="flex items-center justify-between">
											<span className="text-xs text-white">
												{(item.sizeBytes / 1024).toFixed(0)} KB
											</span>
											<Button
												variant="ghost"
												size="icon-sm"
												className="text-white hover:bg-red-500"
												onClick={() => handleDeleteMedia(item.id)}
											>
												<Trash2 className="h-4 w-4" />
											</Button>
										</div>
									</div>
								</div>
							))}
						</div>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
