"use client";
import { cn } from "@/lib/utils";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useAuthStore } from "@/store/useAuthStore";

type FooterLink = {
	title: string;
	href: string;
	icon?: ReactNode;
};

type FooterSection = {
	label: string;
	links: FooterLink[];
};

const footerLinks: FooterSection[] = [
	{
		label: "Shop",
		links: [
			{ title: "All products", href: "/search" },
			{ title: "Best sellers", href: "/search?tag=Best%20Sellers" },
			{ title: "Cleansers", href: "/search?tag=Cleanser" },
			{ title: "Face serums", href: "/search?tag=Face%20Serum" },
		],
	},
	{
		label: "Skin concerns",
		links: [
			{ title: "Acne & blemishes", href: "/search?tag=Acne%20%26%20Blemishes" },
			{ title: "Anti-aging", href: "/search?tag=Anti-Aging" },
			{ title: "Dark spots", href: "/search?tag=Dark%20Spots" },
			{ title: "Moisturizers", href: "/search?tag=Moisturizer" },
		],
	},
	{
		label: "Popular brands",
		links: [
			{ title: "Golden Pearl", href: "/search?brand=Golden%20Pearl" },
			{ title: "Eveline", href: "/search?brand=Eveline" },
			{ title: "Skin1004", href: "/search?brand=Skin1004" },
			{ title: "oneskin", href: "/search?brand=oneskin" },
		],
	},
	{
		label: "Account",
		links: [],
	},
];

export function Footer() {
	const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
	const isInitializing = useAuthStore((state) => state.isInitializing);
	const accountLinks: FooterLink[] = isAuthenticated
		? [
				{ title: "Profile", href: "/profile" },
				{ title: "Orders", href: "/profile/orders" },
				{ title: "Addresses", href: "/profile/addresses" },
				{ title: "Search history", href: "/profile/searches" },
			]
		: [
				{ title: "Sign in", href: "/login" },
				{ title: "Create account", href: "/signup" },
			];
	const visibleFooterLinks = footerLinks
		.filter((section) => section.label !== "Account" || !isInitializing)
		.map((section) =>
			section.label === "Account"
				? {
						...section,
						label: isAuthenticated ? "Your account" : "Get started",
						links: accountLinks,
					}
				: section
		);

	return (
		<footer
			className={cn(
				"relative mx-auto flex w-full max-w-5xl flex-col items-center justify-center rounded-t-4xl border-t px-6 md:rounded-t-6xl md:px-8",
				"dark:bg-[radial-gradient(35%_128px_at_50%_0%,--theme(--color-foreground/.1),transparent)]"
			)}
		>
			<div className="absolute top-0 right-1/2 left-1/2 h-px w-1/3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground/20 blur" />

			<div className="grid w-full gap-8 py-6 md:py-8 lg:grid-cols-3 lg:gap-8">
				<AnimatedContainer className="space-y-4">
					<Link href="/" className="font-semibold tracking-tight text-foreground">
						Skin Care
					</Link>
					<p className="mt-8 text-muted-foreground text-sm md:mt-0">
						Find skincare for your routine and skin concerns.
					</p>
				</AnimatedContainer>

				<div className="mt-10 grid grid-cols-2 gap-8 md:grid-cols-4 lg:col-span-2 lg:mt-0">
					{visibleFooterLinks.map((section, index) => (
						<AnimatedContainer delay={0.1 + index * 0.1} key={section.label}>
							<div className="mb-10 md:mb-0">
								<h3 className="font-heading text-xs">{section.label}</h3>
								<ul className="mt-4 space-y-2 text-muted-foreground text-sm">
									{section.links.map((link) => (
										<li key={link.title}>
											<a
												className="inline-flex items-center duration-250 hover:text-foreground [&_svg]:me-1.5 [&_svg]:size-3.5"
												href={link.href}
												key={`${section.label}-${link.title}`}
											>
												{link.title}
											</a>
										</li>
									))}
								</ul>
							</div>
						</AnimatedContainer>
					))}
				</div>
			</div>
			<div className="h-px w-full bg-linear-to-r via-border" />
			<div className="flex w-full items-center justify-center py-4">
				<p className="text-muted-foreground text-sm">
					&copy; 2026 Skin Care, all rights reserved
				</p>
			</div>
		</footer>
	);
}

function AnimatedContainer({
	className,
	delay = 0.1,
	children,
}: {
	delay?: number;
	className?: string;
	children: ReactNode;
}) {
	const shouldReduceMotion = useReducedMotion();

	if (shouldReduceMotion) {
		return children;
	}

	return (
		<motion.div
			className={className}
			initial={{ filter: "blur(4px)", translateY: -8, opacity: 0 }}
			transition={{ delay, duration: 0.8 }}
			viewport={{ once: true }}
			whileInView={{ filter: "blur(0px)", translateY: 0, opacity: 1 }}
		>
			{children}
		</motion.div>
	);
}
