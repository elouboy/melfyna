"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Upload, Trash2, Play, Image as ImageIcon } from "lucide-react";

type SiteAsset = {
	id: string;
	key: string;
	type: "image" | "video";
	r2Key: string;
	mimeType: string;
	sizeBytes: number;
	url?: string | null;
};

const ASSET_DEFINITIONS = [
	{
		key: "home.heroVideo",
		label: "Home Hero Video",
		description: "The main hero video displayed on the homepage",
		type: "video" as const,
		accept: "video/*",
	},
	{
		key: "home.heroPoster",
		label: "Home Hero Poster",
		description: "Poster image shown while the hero video loads",
		type: "image" as const,
		accept: "image/*",
	},
];

export default function SiteAssetsPage() {
	const [assets, setAssets] = useState<Record<string, SiteAsset | null>>({});
	const [loading, setLoading] = useState(true);
	const [uploading, setUploading] = useState<string | null>(null);

	useEffect(() => {
		fetchAssets();
	}, []);

	async function fetchAssets() {
		try {
			const res = await fetch("/api/store/home");
			const data = (await res.json()) as {
				hero?: { videoUrl?: string | null; posterUrl?: string | null };
			};

			const assetMap: Record<string, SiteAsset | null> = {};
			ASSET_DEFINITIONS.forEach((def) => {
				assetMap[def.key] = null;
			});

			if (data.hero?.videoUrl) {
				assetMap["home.heroVideo"] = {
					id: "hero-video",
					key: "home.heroVideo",
					type: "video",
					r2Key: "",
					mimeType: "video/mp4",
					sizeBytes: 0,
					url: data.hero.videoUrl,
				};
			}

			if (data.hero?.posterUrl) {
				assetMap["home.heroPoster"] = {
					id: "hero-poster",
					key: "home.heroPoster",
					type: "image",
					r2Key: "",
					mimeType: "image/jpeg",
					sizeBytes: 0,
					url: data.hero.posterUrl,
				};
			}

			setAssets(assetMap);
		} catch (error) {
			console.error("Failed to fetch assets:", error);
		} finally {
			setLoading(false);
		}
	}

	async function handleUpload(assetKey: string, file: File, type: "image" | "video") {
		setUploading(assetKey);

		try {
			// 1. Request upload URL
			const uploadRequestRes = await fetch("/api/dashboard/media/upload-request", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					scope: "site",
					type,
					mimeType: file.type,
					fileName: file.name,
				}),
			});

			if (!uploadRequestRes.ok) {
				throw new Error("Failed to get upload URL");
			}

			const { key, uploadUrl } = (await uploadRequestRes.json()) as { key: string; uploadUrl: string };

			// 2. Upload file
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
					scope: "site",
					type,
					r2Key: key,
					mimeType: file.type,
					sizeBytes: file.size,
					assetKey,
				}),
			});

			if (!confirmRes.ok) {
				throw new Error("Failed to confirm upload");
			}

			fetchAssets();
		} catch (error) {
			console.error("Upload error:", error);
			alert(error instanceof Error ? error.message : "Upload failed");
		} finally {
			setUploading(null);
		}
	}

	async function handleDelete(assetKey: string) {
		const asset = assets[assetKey];
		if (!asset) return;

		if (!confirm("Are you sure you want to delete this asset?")) return;

		try {
			await fetch("/api/dashboard/media", {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ siteAssetId: asset.id }),
			});
			fetchAssets();
		} catch (error) {
			console.error("Failed to delete asset:", error);
		}
	}

	if (loading) {
		return <div className="flex items-center justify-center p-8">Loading...</div>;
	}

	return (
		<div className="space-y-6">
			<h1 className="text-2xl font-bold">Site Assets</h1>

			<div className="grid gap-6 md:grid-cols-2">
				{ASSET_DEFINITIONS.map((def) => {
					const asset = assets[def.key];
					const isUploading = uploading === def.key;

					return (
						<Card key={def.key}>
							<CardHeader>
								<CardTitle className="flex items-center gap-2">
									{def.type === "video" ? (
										<Play className="h-5 w-5" />
									) : (
										<ImageIcon className="h-5 w-5" />
									)}
									{def.label}
								</CardTitle>
								<CardDescription>{def.description}</CardDescription>
							</CardHeader>
							<CardContent>
								{asset?.url ? (
									<div className="space-y-4">
										<div className="relative aspect-video overflow-hidden rounded-lg border bg-muted">
											{def.type === "video" ? (
												<video
													src={asset.url}
													controls
													className="h-full w-full object-contain"
												/>
											) : (
												<img
													src={asset.url}
													alt={def.label}
													className="h-full w-full object-contain"
												/>
											)}
										</div>
										<div className="flex items-center justify-between">
											<span className="text-sm text-muted-foreground">
												{asset.mimeType}
											</span>
											<div className="flex gap-2">
												<label>
													<input
														type="file"
														accept={def.accept}
														onChange={(e) => {
															const file = e.target.files?.[0];
															if (file) {
																handleUpload(def.key, file, def.type);
															}
															e.target.value = "";
														}}
														disabled={isUploading}
														className="hidden"
													/>
													<Button variant="outline" size="sm" asChild disabled={isUploading}>
														<span>
															<Upload className="mr-2 h-4 w-4" />
															Replace
														</span>
													</Button>
												</label>
												<Button
													variant="destructive"
													size="sm"
													onClick={() => handleDelete(def.key)}
												>
													<Trash2 className="mr-2 h-4 w-4" />
													Delete
												</Button>
											</div>
										</div>
									</div>
								) : (
									<div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-8">
										<div className="text-muted-foreground mb-4">
											{def.type === "video" ? (
												<Play className="h-12 w-12" />
											) : (
												<ImageIcon className="h-12 w-12" />
											)}
										</div>
										<p className="text-sm text-muted-foreground mb-4">
											No {def.type} uploaded yet
										</p>
										<label>
											<input
												type="file"
												accept={def.accept}
												onChange={(e) => {
													const file = e.target.files?.[0];
													if (file) {
														handleUpload(def.key, file, def.type);
													}
													e.target.value = "";
												}}
												disabled={isUploading}
												className="hidden"
											/>
											<Button asChild disabled={isUploading}>
												<span>
													<Upload className="mr-2 h-4 w-4" />
													{isUploading ? "Uploading..." : `Upload ${def.type}`}
												</span>
											</Button>
										</label>
									</div>
								)}
							</CardContent>
						</Card>
					);
				})}
			</div>
		</div>
	);
}
