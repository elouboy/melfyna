"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const navItems = [
	{ href: "/dashboard", label: "Dashboard" },
	{ href: "/dashboard/products", label: "Products" },
	{ href: "/dashboard/orders", label: "Orders" },
	{ href: "/dashboard/inventory", label: "Inventory" },
	{ href: "/dashboard/site-assets", label: "Site Assets" },
];

export default function DashboardLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	const pathname = usePathname();

	return (
		<div className="min-h-screen bg-background">
			<nav className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
				<div className="container flex h-14 items-center">
					<Link href="/dashboard" className="mr-6 font-semibold">
						Melfyna Admin
					</Link>
					<div className="flex items-center gap-4 text-sm">
						{navItems.map((item) => (
							<Link
								key={item.href}
								href={item.href}
								className={cn(
									"transition-colors hover:text-foreground/80",
									pathname === item.href
										? "text-foreground"
										: "text-foreground/60"
								)}
							>
								{item.label}
							</Link>
						))}
					</div>
				</div>
			</nav>
			<main className="container py-6">{children}</main>
		</div>
	);
}
