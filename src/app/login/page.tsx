import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { isAuthEnabled, isCurrentRequestAuthenticated } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!isAuthEnabled() || (await isCurrentRequestAuthenticated())) {
    redirect("/");
  }

  return <LoginForm />;
}
