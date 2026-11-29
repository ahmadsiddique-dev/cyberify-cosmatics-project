"use client";

import { ProfileImageUpload } from "@/app/profile/profile-image-upload";
import { useAuthStore } from "@/store/useAuthStore";

export default function ProfilePage() {
  const user = useAuthStore((state) => state.user);

  return (
    <section className="rounded-xl border p-5 sm:p-6">
      <div className="mb-5">
        <h2 className="text-xl font-semibold">Profile details</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Account details from your signed-in profile.
        </p>
      </div>
      <div className="mb-6 border-b pb-6">
        <ProfileImageUpload />
      </div>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted-foreground">Full name</dt>
          <dd className="mt-1 font-medium">{user?.fullName ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Username</dt>
          <dd className="mt-1 font-medium">{user?.userName ?? "—"}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-sm text-muted-foreground">Email address</dt>
          <dd className="mt-1 font-medium">{user?.email ?? "—"}</dd>
        </div>
      </dl>
    </section>
  );
}
