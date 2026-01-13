"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Plus, Pencil, Trash2 } from "lucide-react";

type Product = {
	id: string;
	name: string;
	slug: string;
	description: string | null;
	isActive: boolean;
	subcategory?: {
		name: string;
		category?: {
			name: string;
		};
	} | null;
};

export default function ProductsPage() {
	const [products, setProducts] = useState<Product[]>([]);
	const [loading, setLoading] = useState(true);
	const [isCreateOpen, setIsCreateOpen] = useState(false);
	const [newProduct, setNewProduct] = useState({ name: "", description: "" });

	useEffect(() => {
		fetchProducts();
	}, []);

	async function fetchProducts() {
		try {
			const res = await fetch("/api/dashboard/products");
			const data = (await res.json()) as { products?: Product[] };
			setProducts(data.products || []);
		} catch (error) {
			console.error("Failed to fetch products:", error);
		} finally {
			setLoading(false);
		}
	}

	async function handleCreate() {
		try {
			const res = await fetch("/api/dashboard/products", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(newProduct),
			});

			if (res.ok) {
				setIsCreateOpen(false);
				setNewProduct({ name: "", description: "" });
				fetchProducts();
			}
		} catch (error) {
			console.error("Failed to create product:", error);
		}
	}

	async function handleDelete(id: string) {
		if (!confirm("Are you sure you want to delete this product?")) return;

		try {
			await fetch(`/api/dashboard/products/${id}`, { method: "DELETE" });
			fetchProducts();
		} catch (error) {
			console.error("Failed to delete product:", error);
		}
	}

	if (loading) {
		return <div className="flex items-center justify-center p-8">Loading...</div>;
	}

	return (
		<div className="space-y-6">
			<div className="flex items-center justify-between">
				<h1 className="text-2xl font-bold">Products</h1>
				<Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
					<DialogTrigger asChild>
						<Button>
							<Plus className="mr-2 h-4 w-4" />
							Add Product
						</Button>
					</DialogTrigger>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>Create New Product</DialogTitle>
						</DialogHeader>
						<div className="space-y-4 py-4">
							<div>
								<label className="text-sm font-medium">Name</label>
								<input
									type="text"
									value={newProduct.name}
									onChange={(e) =>
										setNewProduct({ ...newProduct, name: e.target.value })
									}
									className="mt-1 w-full rounded-md border px-3 py-2"
									placeholder="Product name"
								/>
							</div>
							<div>
								<label className="text-sm font-medium">Description</label>
								<textarea
									value={newProduct.description}
									onChange={(e) =>
										setNewProduct({ ...newProduct, description: e.target.value })
									}
									className="mt-1 w-full rounded-md border px-3 py-2"
									placeholder="Product description"
									rows={3}
								/>
							</div>
							<Button onClick={handleCreate} className="w-full">
								Create Product
							</Button>
						</div>
					</DialogContent>
				</Dialog>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>All Products</CardTitle>
				</CardHeader>
				<CardContent>
					{products.length === 0 ? (
						<p className="text-muted-foreground text-center py-8">
							No products yet. Create your first product above.
						</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Name</TableHead>
									<TableHead>Category</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="w-[100px]">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{products.map((product) => (
									<TableRow key={product.id}>
										<TableCell className="font-medium">{product.name}</TableCell>
										<TableCell>
											{product.subcategory?.category?.name || "-"}
											{product.subcategory?.name && ` / ${product.subcategory.name}`}
										</TableCell>
										<TableCell>
											<span
												className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${
													product.isActive
														? "bg-green-100 text-green-800"
														: "bg-gray-100 text-gray-800"
												}`}
											>
												{product.isActive ? "Active" : "Inactive"}
											</span>
										</TableCell>
										<TableCell>
											<div className="flex items-center gap-2">
												<Link href={`/dashboard/products/${product.id}`}>
													<Button variant="ghost" size="icon-sm">
														<Pencil className="h-4 w-4" />
													</Button>
												</Link>
												<Button
													variant="ghost"
													size="icon-sm"
													onClick={() => handleDelete(product.id)}
												>
													<Trash2 className="h-4 w-4" />
												</Button>
											</div>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
