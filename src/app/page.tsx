import { redirect } from "next/navigation";
import { StudioApp } from "@/components/StudioApp";
import { isAuthEnabled, isCurrentRequestAuthenticated } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authEnabled = isAuthEnabled();
  if (authEnabled && !(await isCurrentRequestAuthenticated())) {
    redirect("/login");
  }

  return <StudioApp authEnabled={authEnabled} />;
}
