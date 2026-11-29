"use client";

import { cn } from "@/lib/utils";
import { useScroll } from "@/hooks/use-scroll";
import { Button } from "@/components/ui/button";
import { DesktopNav } from "./desktop-nav";
import { MobileNav } from "./mobile-nav";
import Image from "next/image";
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
  ChevronDownIcon,
  MapPinIcon,
  LogOutIcon,
  MessageSquareTextIcon,
  PackageIcon,
  ScanSearch,
  Search,
  UserRoundIcon,
  Clock3Icon,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import ImageSearch from "./ImageSearch";
import { useRouter } from "next/navigation";

export function Header() {
  const scrolled = useScroll(10);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isInitializing = useAuthStore((state) => state.isInitializing);
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();
  const router = useRouter();

  return (
    <header
      className={cn("sticky top-0 z-50 w-full border-transparent border-b", {
        "border-border bg-background/95 backdrop-blur-sm supports-backdrop-filter:bg-background/50":
          scrolled,
      })}
    >
      <nav className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
        <div className="flex items-center gap-5">
          <a
            className="rounded-lg px-3 py-2.5 hover:bg-muted dark:hover:bg-muted/50"
            href="#"
          >
            <Image
              className="text-white"
              src="/logo.svg"
              alt="Logo"
              width={40}
              height={40}
            />
          </a>
          <DesktopNav />
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <Input type="text" placeholder="search" />
          <Popover>
            <PopoverTrigger>
              <Button>
                <ScanSearch />
              </Button>
            </PopoverTrigger>
            <PopoverContent>
              <div>
                <ImageSearch />
              </div>
            </PopoverContent>
          </Popover>
          <Button variant={"ghost"}>
            <Search />
          </Button>
          {isInitializing ? null : isAuthenticated ? (
            user === null ? (
              <Link href="/dashboard">
                <Button variant="outline">My account</Button>
              </Link>
            ) : (
              <div className="flex items-center justify-center">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="outline"
                        className="w-auto max-w-52 justify-start"
                        aria-label={`Open ${user.fullName}'s account menu`}
                      />
                    }
                  >
                    <Avatar className="size-6">
                      <AvatarFallback>{getInitials(user.fullName)}</AvatarFallback>
                    </Avatar>
                    <span className="truncate text-sm font-medium">
                      {user.fullName}
                    </span>
                    <ChevronDownIcon
                      className="ml-auto size-4 shrink-0 opacity-60"
                      aria-hidden="true"
                    />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-72" align="end" sideOffset={8}>
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="flex items-center gap-3 px-2 py-3">
                        <Avatar>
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
                      <DropdownMenuItem onClick={() => router.push("/dashboard#profile")}>
                        <UserRoundIcon aria-hidden="true" />
                        Account overview
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push("/dashboard#orders")}>
                        <PackageIcon aria-hidden="true" />
                        Orders
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push("/dashboard#addresses")}>
                        <MapPinIcon aria-hidden="true" />
                        Addresses
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push("/dashboard#searches")}>
                        <Clock3Icon aria-hidden="true" />
                        Search history
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => router.push("/dashboard#reviews")}>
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
