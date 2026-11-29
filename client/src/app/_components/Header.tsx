"use client";

import { cn } from "@/lib/utils";
import { useScroll } from "@/hooks/use-scroll";
import { Button } from "@/components/ui/button";
import { DesktopNav } from "./desktop-nav";
import { MobileNav } from "./mobile-nav";
import Link from "next/link";
import { useAuthStore } from "@/store/useAuthStore";
import { useLogout } from "@/hooks/use-logout";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  MapPinIcon,
  LogOutIcon,
  MessageSquareTextIcon,
  PackageIcon,
  ScanSearch,
  Search,
  UserRoundIcon,
  Clock3Icon,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import ImageSearch from "./ImageSearch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";

export function Header() {
  const scrolled = useScroll(10);
  const [imageSearchOpen, setImageSearchOpen] = useState(false);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isInitializing = useAuthStore((state) => state.isInitializing);
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchTerm.trim();
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
  }

  return (
    <header
      className={cn("sticky top-0 z-50 w-full border-transparent border-b", {
        "border-border bg-background/95 backdrop-blur-sm supports-backdrop-filter:bg-background/50":
          scrolled,
      })}
    >
      <nav className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
        <div className="flex items-center gap-5">
          <Link
            className="rounded-lg px-3 py-2.5 font-semibold tracking-tight text-foreground hover:bg-muted dark:hover:bg-muted/50"
            href="/"
          >
            Skin Care
          </Link>
          <DesktopNav />
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <form
            className="flex items-center gap-1"
            role="search"
            onSubmit={handleSearch}
          >
            <div className="relative w-40 lg:w-48">
              <Input
                className="w-full pr-9"
                type="search"
                placeholder="Search products"
                aria-label="Search products"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
              <Popover open={imageSearchOpen} onOpenChange={setImageSearchOpen}>
                <PopoverTrigger
                  render={
                    <Button
                      type="button"
                      size="icon-xs"
                      className="absolute right-1 top-1/2 -translate-y-1/2"
                      aria-label="Search with an image"
                    />
                  }
                >
                  <ScanSearch className="size-4" />
                </PopoverTrigger>
                <PopoverContent
                  className="w-[min(94vw,540px)] p-0"
                  align="end"
                  sideOffset={8}
                >
                  <ImageSearch active={imageSearchOpen} />
                </PopoverContent>
              </Popover>
            </div>
            <Button
              type="submit"
              variant="ghost"
              size="icon"
              aria-label="Submit product search"
            >
              <Search />
            </Button>
          </form>
          {isInitializing ? null : isAuthenticated ? (
            user === null ? (
              <Link href="/profile">
                <Button variant="outline">My account</Button>
              </Link>
            ) : (
              <div className="flex items-center justify-center">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-lg"
                        className="rounded-full p-0"
                        aria-label="Open account menu"
                      />
                    }
                  >
                    <Avatar className="size-8">
                      {user.profileImage && (
                        <AvatarImage
                          key={user.profileImage}
                          src={user.profileImage}
                          alt={user.fullName}
                        />
                      )}
                      <AvatarFallback>{getInitials(user.fullName)}</AvatarFallback>
                    </Avatar>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-72" align="end" sideOffset={8}>
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="flex items-center gap-3 px-2 py-3">
                        <Avatar>
                          {user.profileImage && (
                            <AvatarImage
                              key={user.profileImage}
                              src={user.profileImage}
                              alt={user.fullName}
                            />
                          )}
                          <AvatarFallback>{getInitials(user.fullName)}</AvatarFallback>
                        </Avatar>
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate text-sm font-medium text-foreground">
                            {user.fullName}
                          </span>
                          <span className="truncate text-xs font-normal text-muted-foreground">
                            {user.email}
                          </span>
                        </div>
                      </DropdownMenuLabel>
                    </DropdownMenuGroup>
                    <div className="my-1 border-t" />
                    <DropdownMenuGroup>
                      <DropdownMenuItem onClick={() => router.push("/profile")}>
                        <UserRoundIcon aria-hidden="true" />
                        Profile
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push("/profile/orders")}>
                        <PackageIcon aria-hidden="true" />
                        Orders
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push("/profile/addresses")}>
                        <MapPinIcon aria-hidden="true" />
                        Addresses
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push("/profile/searches")}>
                        <Clock3Icon aria-hidden="true" />
                        Search history
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push("/profile/reviews")}>
                        <MessageSquareTextIcon aria-hidden="true" />
                        Reviews
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <div className="my-1 border-t" />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => void logout()}
                    >
                      <LogOutIcon aria-hidden="true" />
                      Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )
          ) : (
            <>
              <Link href="/login">
                <Button variant="outline">Sign In</Button>
              </Link>
              <Link href="/signup">
                <Button>Get Started</Button>
              </Link>
            </>
          )}
        </div>
        <MobileNav />
      </nav>
    </header>
  );
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
