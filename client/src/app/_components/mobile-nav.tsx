import { cn } from "@/lib/utils";
import React from "react";
import { Button } from "@/components/ui/button";
import { Portal, PortalBackdrop } from "@/components/ui/portal";
import { companyLinks, companyLinks2, productLinks } from "./nav-links";
import { LinkItem } from "./sheard";
import { XIcon, MenuIcon } from "lucide-react";
import Link from "next/link";
import { useAuthStore } from "@/store/useAuthStore";
import { useLogout } from "@/hooks/use-logout";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import ImageSearch from "./ImageSearch";
import { ScanSearch } from "lucide-react";

export function MobileNav() {
	const [open, setOpen] = React.useState(false);
	const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
	const isInitializing = useAuthStore((state) => state.isInitializing);
	const user = useAuthStore((state) => state.user);
	const logout = useLogout();
	const router = useRouter();
	const [searchTerm, setSearchTerm] = React.useState("");

	function handleSearch(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const query = searchTerm.trim();
		setOpen(false);
		router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
	}

	return (
		<div className="md:hidden">
			<Button
				aria-controls="mobile-menu"
				aria-expanded={open}
				aria-label="Toggle menu"
				className="md:hidden"
				onClick={() => setOpen(!open)}
				size="icon"
				variant="outline"
			>
				<div
					className={cn(
						"transition-all",
						open ? "scale-100 opacity-100" : "scale-0 opacity-0"
					)}
				>
					<XIcon
					/>
				</div>
				<div
					className={cn(
						"absolute transition-all",
						open ? "scale-0 opacity-0" : "scale-100 opacity-100"
					)}
				>
					<MenuIcon
					/>
				</div>
			</Button>
			{open && (
				<Portal className="top-14">
					<PortalBackdrop />
					<div
						className={cn(
							"size-full overflow-y-auto p-4",
							"data-[slot=open]:zoom-in-97 ease-out data-[slot=open]:animate-in"
						)}
						data-slot={open ? "open" : "closed"}
					>
						<form
							className="mb-5 flex items-center gap-2"
							role="search"
							onSubmit={handleSearch}
						>
							<Input
								type="search"
								placeholder="Search products"
								aria-label="Search products"
								value={searchTerm}
								onChange={(event) => setSearchTerm(event.target.value)}
							/>
							<Button type="submit" size="icon" aria-label="Submit product search">
								<Search />
							</Button>
						</form>
						<div className="mb-5 overflow-hidden rounded-2xl border bg-card">
							<div className="flex items-center gap-2 px-4 pt-4 text-sm font-medium">
								<ScanSearch className="size-4" aria-hidden="true" />
								Image search
							</div>
							<ImageSearch active={open} />
						</div>
						<div className="flex w-full flex-col gap-y-2">
							<span className="text-sm">Product</span>
							{productLinks.map((link) => (
								<LinkItem
									className="rounded-lg p-2 active:bg-muted dark:active:bg-muted/50"
									key={`product-${link.label}`}
									{...link}
								/>
							))}
							<span className="text-sm">Brands</span>
							{companyLinks.map((link) => (
								<LinkItem
									className="rounded-lg p-2 active:bg-muted dark:active:bg-muted/50"
									key={`company-${link.label}`}
									{...link}
								/>
							))}
							{companyLinks2.map((link) => (
								<LinkItem
									className="rounded-lg p-2 active:bg-muted dark:active:bg-muted/50"
									key={`company-${link.label}`}
									{...link}
								/>
							))}
						</div>
						<div className="mt-5 flex flex-col gap-2">
							{isInitializing ? null : isAuthenticated && user ? (
								<>
									<div className="flex items-center gap-3 rounded-lg border p-3">
										<Avatar>
											{user.profileImage && (
												<AvatarImage
													key={user.profileImage}
													src={user.profileImage}
													alt={user.fullName}
												/>
											)}
											<AvatarFallback>
												{user.fullName
													.trim()
													.split(/\s+/)
													.slice(0, 2)
													.map((part) => part[0]?.toUpperCase() ?? "")
													.join("")}
											</AvatarFallback>
										</Avatar>
										<div className="min-w-0">
											<p className="truncate font-medium">{user.fullName}</p>
											<p className="truncate text-sm text-muted-foreground">{user.email}</p>
										</div>
									</div>
									<Link
										href="/profile"
										onClick={() => setOpen(false)}
										className="rounded-lg border p-3 text-sm hover:bg-muted"
									>
										My account, orders & saved details
									</Link>
									<Button
										className="w-full"
										variant="outline"
										onClick={() => void logout()}
									>
										Sign out
									</Button>
								</>
							) : (
								<>
									<Link href="/login" onClick={() => setOpen(false)}>
										<Button className="w-full" variant="outline">
											Sign in
										</Button>
									</Link>
									<Link href="/signup" onClick={() => setOpen(false)}>
										<Button className="w-full">Get started</Button>
									</Link>
								</>
							)}
						</div>
					</div>
				</Portal>
			)}
		</div>
	);
}
