"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Clock3Icon,
  LogOutIcon,
  MapPinIcon,
  MessageSquareTextIcon,
  PackageIcon,
  UserRoundIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useLogout } from "@/hooks/use-logout";
import { useAuthStore } from "@/store/useAuthStore";

const sections = [
  { href: "/profile", label: "Profile", icon: UserRoundIcon },
  { href: "/profile/orders", label: "Orders", icon: PackageIcon },
  { href: "/profile/addresses", label: "Addresses", icon: MapPinIcon },
  { href: "/profile/searches", label: "Search history", icon: Clock3Icon },
  { href: "/profile/reviews", label: "Reviews", icon: MessageSquareTextIcon },
];

export function ProfileShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();
  const activeSection =
    sections.find((section) => section.href === pathname) ?? sections[0];
  const firstName = user?.fullName.trim().split(/\s+/)[0];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted-foreground">Your account</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            {pathname === "/profile" && firstName
              ? `Welcome, ${firstName}`
              : activeSection.label}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {pathname === "/profile"
              ? "Manage your profile and account details."
              : `View your ${activeSection.label.toLowerCase()}.`}
          </p>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3 lg:sticky lg:top-20 lg:h-fit">
          <nav
            aria-label="Account sections"
            className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible"
          >
            {sections.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;

              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:border-transparent",
                    active && "bg-muted text-foreground lg:border-border"
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </Link>
              );
            })}
          </nav>
          <Button
            variant="ghost"
            className="mt-1 text-red-500 hover:text-red-500 hover:bg-red-100 w-full justify-start"
            onClick={() => void logout()}
          >
            <LogOutIcon className="size-4" aria-hidden="true" />
            Sign out
          </Button>
        </div>

        <div className="min-w-0">{children}</div>
      </div>
    </main>
  );
}
