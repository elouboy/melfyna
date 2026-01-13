import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function OrdersPage() {
	return (
		<div className="space-y-6">
			<h1 className="text-2xl font-bold">Orders</h1>

			<Card>
				<CardHeader>
					<CardTitle>All Orders</CardTitle>
				</CardHeader>
				<CardContent>
					<p className="text-muted-foreground text-center py-8">
						No orders yet.
					</p>
				</CardContent>
			</Card>
		</div>
	);
}
