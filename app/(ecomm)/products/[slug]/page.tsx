"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Play, ChevronLeft, ChevronRight } from "lucide-react";

type MediaItem = {
	id: string;
	type: "image" | "video";
	url: string | null;
	posterUrl: string | null;
};

type Variant = {
	id: string;
	sku: string;
	size: string | null;
	style: string | null;
	priceInCents: number;
	stockQuantity: number;
};

type Product = {
	id: string;
	name: string;
	slug: string;
	description: string | null;
	subcategory?: {
		name: string;
		category?: {
			name: string;
		};
	} | null;
};

export default function ProductDetailPage() {
	const params = useParams();
	const slug = params.slug as string;

	const [product, setProduct] = useState<Product | null>(null);
	const [media, setMedia] = useState<MediaItem[]>([]);
	const [variants, setVariants] = useState<Variant[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	const [selectedMediaIndex, setSelectedMediaIndex] = useState(0);
	const [selectedVariant, setSelectedVariant] = useState<Variant | null>(null);
	const [quantity, setQuantity] = useState(1);

	useEffect(() => {
		async function fetchProduct() {
			try {
				const res = await fetch(`/api/store/products/${slug}`);
				if (!res.ok) {
					if (res.status === 404) {
						setError("Product not found");
					} else {
						setError("Failed to load product");
					}
					return;
				}

				const data = (await res.json()) as {
					product?: Product;
					media?: MediaItem[];
					variants?: Variant[];
				};
				setProduct(data.product || null);
				setMedia(data.media || []);
				setVariants(data.variants || []);

				if (data.variants && data.variants.length > 0) {
					setSelectedVariant(data.variants[0]);
				}
			} catch (err) {
				console.error("Failed to fetch product:", err);
				setError("Failed to load product");
			} finally {
				setLoading(false);
			}
		}

		fetchProduct();
	}, [slug]);

	function formatPrice(cents: number): string {
		return new Intl.NumberFormat("en-US", {
			style: "currency",
			currency: "USD",
		}).format(cents / 100);
	}

	function nextMedia() {
		setSelectedMediaIndex((i) => (i + 1) % media.length);
	}

	function prevMedia() {
		setSelectedMediaIndex((i) => (i - 1 + media.length) % media.length);
	}

	if (loading) {
		return (
			<div className="min-h-screen flex items-center justify-center">
				<div className="animate-pulse text-muted-foreground">Loading...</div>
			</div>
		);
	}

	if (error || !product) {
		return (
			<div className="min-h-screen flex flex-col items-center justify-center">
				<p className="text-muted-foreground mb-4">{error || "Product not found"}</p>
				<Link href="/">
					<Button variant="outline">
						<ArrowLeft className="mr-2 h-4 w-4" />
						Back to Home
					</Button>
				</Link>
			</div>
		);
	}

	const selectedMedia = media[selectedMediaIndex];
	const sizes = [...new Set(variants.map((v) => v.size).filter(Boolean))];
	const styles = [...new Set(variants.map((v) => v.style).filter(Boolean))];

	return (
		<div className="min-h-screen">
			<div className="container py-8">
				<Link
					href="/"
					className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-6"
				>
					<ArrowLeft className="mr-2 h-4 w-4" />
					Back to Products
				</Link>

				<div className="grid gap-8 md:grid-cols-2">
					{/* Media Gallery */}
					<div className="space-y-4">
						<div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
							{selectedMedia ? (
								selectedMedia.type === "image" ? (
									<img
										src={selectedMedia.url || ""}
										alt={product.name}
										className="h-full w-full object-contain"
									/>
								) : (
									<video
										src={selectedMedia.url || ""}
										poster={selectedMedia.posterUrl || undefined}
										controls
										className="h-full w-full object-contain"
									/>
								)
							) : (
								<div className="h-full w-full flex items-center justify-center text-muted-foreground">
									No image available
								</div>
							)}

							{media.length > 1 && (
								<>
									<Button
										variant="ghost"
										size="icon"
										className="absolute left-2 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white"
										onClick={prevMedia}
									>
										<ChevronLeft className="h-6 w-6" />
									</Button>
									<Button
										variant="ghost"
										size="icon"
										className="absolute right-2 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white"
										onClick={nextMedia}
									>
										<ChevronRight className="h-6 w-6" />
									</Button>
								</>
							)}
						</div>

						{media.length > 1 && (
							<div className="flex gap-2 overflow-x-auto pb-2">
								{media.map((item, index) => (
									<button
										key={item.id}
										onClick={() => setSelectedMediaIndex(index)}
										className={`relative flex-shrink-0 w-20 h-20 overflow-hidden rounded border-2 transition-colors ${
											index === selectedMediaIndex
												? "border-primary"
												: "border-transparent"
										}`}
									>
										{item.type === "image" ? (
											<img
												src={item.url || ""}
												alt=""
												className="h-full w-full object-cover"
											/>
										) : (
											<div className="h-full w-full bg-muted flex items-center justify-center">
												<Play className="h-6 w-6 text-muted-foreground" />
											</div>
										)}
									</button>
								))}
							</div>
						)}
					</div>

					{/* Product Info */}
					<div className="space-y-6">
						{product.subcategory && (
							<p className="text-sm text-muted-foreground">
								{product.subcategory.category?.name}
								{" / "}
								{product.subcategory.name}
							</p>
						)}

						<h1 className="text-3xl font-bold">{product.name}</h1>

						{selectedVariant && (
							<p className="text-2xl font-semibold">
								{formatPrice(selectedVariant.priceInCents)}
							</p>
						)}

						{product.description && (
							<p className="text-muted-foreground">{product.description}</p>
						)}

						{/* Size Selection */}
						{sizes.length > 0 && (
							<div>
								<label className="text-sm font-medium mb-2 block">Size</label>
								<div className="flex flex-wrap gap-2">
									{sizes.map((size) => {
										const variantWithSize = variants.find(
											(v) =>
												v.size === size &&
												(selectedVariant?.style
													? v.style === selectedVariant.style
													: true)
										);
										const isAvailable =
											variantWithSize && variantWithSize.stockQuantity > 0;

										return (
											<button
												key={size}
												onClick={() => {
													if (variantWithSize) {
														setSelectedVariant(variantWithSize);
													}
												}}
												disabled={!isAvailable}
												className={`px-4 py-2 rounded border transition-colors ${
													selectedVariant?.size === size
														? "border-primary bg-primary text-primary-foreground"
														: isAvailable
															? "border-border hover:border-primary"
															: "border-border opacity-50 cursor-not-allowed"
												}`}
											>
												{size}
											</button>
										);
									})}
								</div>
							</div>
						)}

						{/* Style Selection */}
						{styles.length > 0 && (
							<div>
								<label className="text-sm font-medium mb-2 block">Style</label>
								<div className="flex flex-wrap gap-2">
									{styles.map((style) => {
										const variantWithStyle = variants.find(
											(v) =>
												v.style === style &&
												(selectedVariant?.size
													? v.size === selectedVariant.size
													: true)
										);
										const isAvailable =
											variantWithStyle && variantWithStyle.stockQuantity > 0;

										return (
											<button
												key={style}
												onClick={() => {
													if (variantWithStyle) {
														setSelectedVariant(variantWithStyle);
													}
												}}
												disabled={!isAvailable}
												className={`px-4 py-2 rounded border transition-colors ${
													selectedVariant?.style === style
														? "border-primary bg-primary text-primary-foreground"
														: isAvailable
															? "border-border hover:border-primary"
															: "border-border opacity-50 cursor-not-allowed"
												}`}
											>
												{style}
											</button>
										);
									})}
								</div>
							</div>
						)}

						{/* Quantity */}
						<div>
							<label className="text-sm font-medium mb-2 block">Quantity</label>
							<div className="flex items-center gap-2">
								<Button
									variant="outline"
									size="icon"
									onClick={() => setQuantity((q) => Math.max(1, q - 1))}
									disabled={quantity <= 1}
								>
									-
								</Button>
								<span className="w-12 text-center">{quantity}</span>
								<Button
									variant="outline"
									size="icon"
									onClick={() =>
										setQuantity((q) =>
											Math.min(selectedVariant?.stockQuantity || 10, q + 1)
										)
									}
									disabled={
										selectedVariant
											? quantity >= selectedVariant.stockQuantity
											: true
									}
								>
									+
								</Button>
								{selectedVariant && (
									<span className="text-sm text-muted-foreground ml-2">
										{selectedVariant.stockQuantity} available
									</span>
								)}
							</div>
						</div>

						{/* Add to Cart */}
						<Button
							size="lg"
							className="w-full"
							disabled={!selectedVariant || selectedVariant.stockQuantity === 0}
						>
							{!selectedVariant
								? "Select options"
								: selectedVariant.stockQuantity === 0
									? "Out of Stock"
									: "Add to Cart"}
						</Button>
					</div>
				</div>
			</div>

			{/* Footer */}
			<footer className="border-t py-8 mt-12">
				<div className="container text-center text-sm text-muted-foreground">
					<p>&copy; {new Date().getFullYear()} Melfyna. All rights reserved.</p>
				</div>
			</footer>
		</div>
	);
}
