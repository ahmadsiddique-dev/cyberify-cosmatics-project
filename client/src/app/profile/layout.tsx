import { RequireAuth } from "@/components/require-auth";
import { Header } from "@/app/_components/Header";
import { Footer } from "@/app/_components/Footer";
import { ProfileShell } from "@/app/profile/profile-shell";

export default function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Header />
      <RequireAuth>
        <ProfileShell>{children}</ProfileShell>
      </RequireAuth>
      <Footer />
    </>
  );
}
