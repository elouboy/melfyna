import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function InventoryPage() {
	return (
		<div className="space-y-6">
			<h1 className="text-2xl font-bold">Inventory</h1>

			<Card>
				<CardHeader>
					<CardTitle>Stock Overview</CardTitle>
				</CardHeader>
				<CardContent>
					<p className="text-muted-foreground text-center py-8">
						No inventory items yet. Create products first.
					</p>
				</CardContent>
			</Card>
		</div>
	);
}
