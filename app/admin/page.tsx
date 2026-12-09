import { redirect } from "next/navigation";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { isAdminEmail, loadAdminSnapshot } from "@/lib/admin/getAdminData";
import AdminClient from "./AdminClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user?.email) {
    redirect("/login?redirect=/admin");
  }

  const authorized = isAdminEmail(user.email);
  if (!authorized) {
    return (
      <AdminClient
        initialAuthorized={false}
        initialAdminEmail={user.email}
        initialDeposits={[]}
        initialUsers={[]}
        initialEvents={[]}
      />
    );
  }

  const snapshot = await loadAdminSnapshot();

  return (
    <AdminClient
      initialAuthorized={true}
      initialAdminEmail={user.email}
      initialDeposits={snapshot.deposits}
      initialUsers={snapshot.users}
      initialEvents={snapshot.events}
      initialError={snapshot.error}
    />
  );
}
