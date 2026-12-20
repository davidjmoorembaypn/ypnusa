import type { Metadata } from "next";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { requireAdminSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Every /admin page needs an admin: an address listed in ADMIN_EMAILS, checked on the server on
 * every request. This gate is the outer door only. A layout is not re-run for every navigation
 * and never runs for a Server Action, so each page, action and /api/admin route also checks for
 * itself (src/lib/admin-gate.test.ts fails the build if one doesn't).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminSession("/admin");
  return (
    <>
      <AdminTabs />
      {children}
    </>
  );
}
