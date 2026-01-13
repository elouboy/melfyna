"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";

type HomeData = {
	hero: {
		videoUrl: string | null;
		posterUrl: string | null;
	};
	sections: Array<{
		id: string;
		type: string;
		title: string | null;
		subtitle: string | null;
	}>;
};

type Product = {
	id: string;
	name: string;
	slug: string;
	description: string | null;
	primaryImageUrl: string | null;
	minPriceInCents: number | null;
	sizes: string[];
	styles: string[];
	hasVariants: boolean;
};

export default function StorefrontHome() {
	const [homeData, setHomeData] = useState<HomeData | null>(null);
	const [products, setProducts] = useState<Product[]>([]);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		async function fetchData() {
			try {
				const [homeRes, productsRes] = await Promise.all([
					fetch("/api/store/home"),
					fetch("/api/store/products"),
				]);

				const homeJson = (await homeRes.json()) as HomeData;
				const productsJson = (await productsRes.json()) as { products?: Product[] };

				setHomeData(homeJson);
				setProducts(productsJson.products || []);
			} catch (error) {
				console.error("Failed to fetch data:", error);
			} finally {
				setLoading(false);
			}
		}

		fetchData();
	}, []);

	function formatPrice(cents: number | null): string {
		if (cents === null) return "Price unavailable";
		return new Intl.NumberFormat("en-US", {
			style: "currency",
			currency: "USD",
		}).format(cents / 100);
	}

	if (loading) {
		return (
			<div className="min-h-screen flex items-center justify-center">
				<div className="animate-pulse text-muted-foreground">Loading...</div>
			</div>
		);
	}

	return (
		<div className="min-h-screen">
			{/* Hero Section */}
			<section className="relative h-[70vh] min-h-[500px] w-full overflow-hidden bg-black">
				{homeData?.hero?.videoUrl ? (
					<video
						autoPlay
						muted
						loop
						playsInline
						poster={homeData.hero.posterUrl || undefined}
						className="absolute inset-0 h-full w-full object-cover"
					>
						<source src={homeData.hero.videoUrl} type="video/mp4" />
					</video>
				) : homeData?.hero?.posterUrl ? (
					<img
						src={homeData.hero.posterUrl}
						alt="Hero"
						className="absolute inset-0 h-full w-full object-cover"
					/>
				) : (
					<div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-gray-900 to-gray-800">
						<div className="text-center text-white">
							<h1 className="text-4xl md:text-6xl font-bold mb-4">Melfyna</h1>
							<p className="text-lg md:text-xl text-gray-300">
								Discover our collection
							</p>
						</div>
					</div>
				)}
				<div className="absolute inset-0 bg-black/30" />
				<div className="absolute inset-0 flex items-center justify-center">
					<div className="text-center text-white">
						<h1 className="text-4xl md:text-6xl font-bold mb-4 drop-shadow-lg">
							Melfyna
						</h1>
						<p className="text-lg md:text-xl text-gray-200 drop-shadow">
							Discover our collection
						</p>
					</div>
				</div>
			</section>

			{/* Products Section */}
			<section className="container py-12 md:py-20">
				<h2 className="text-2xl md:text-3xl font-bold mb-8 text-center">
					Our Products
				</h2>

				{products.length === 0 ? (
					<p className="text-center text-muted-foreground">
						No products available yet.
					</p>
				) : (
					<div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
						{products.map((product) => (
							<Link key={product.id} href={`/products/${product.slug}`}>
								<Card className="group overflow-hidden transition-shadow hover:shadow-lg">
									<div className="aspect-square relative overflow-hidden bg-muted">
										{product.primaryImageUrl ? (
											<img
												src={product.primaryImageUrl}
												alt={product.name}
												className="h-full w-full object-cover transition-transform group-hover:scale-105"
											/>
										) : (
											<div className="h-full w-full flex items-center justify-center text-muted-foreground">
												No image
											</div>
										)}
									</div>
									<CardContent className="p-4">
										<h3 className="font-semibold mb-1 truncate">
											{product.name}
										</h3>
										<p className="text-sm text-muted-foreground mb-2">
											{product.minPriceInCents !== null ? (
												<>From {formatPrice(product.minPriceInCents)}</>
											) : (
												"Price unavailable"
											)}
										</p>
										{(product.sizes.length > 0 || product.styles.length > 0) && (
											<div className="flex flex-wrap gap-1">
												{product.sizes.slice(0, 3).map((size) => (
													<span
														key={size}
														className="inline-block rounded bg-secondary px-2 py-0.5 text-xs"
													>
														{size}
													</span>
												))}
												{product.sizes.length > 3 && (
													<span className="text-xs text-muted-foreground">
														+{product.sizes.length - 3} more
													</span>
												)}
											</div>
										)}
									</CardContent>
								</Card>
							</Link>
						))}
					</div>
				)}
			</section>

			{/* Footer */}
			<footer className="border-t py-8">
				<div className="container text-center text-sm text-muted-foreground">
					<p>&copy; {new Date().getFullYear()} Melfyna. All rights reserved.</p>
				</div>
			</footer>
		</div>
	);
}
