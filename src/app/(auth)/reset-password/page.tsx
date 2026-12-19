import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { UpdatePasswordForm } from "../forms";

export const metadata: Metadata = { title: "Reset password" };

// Reached via the email link -> /auth/callback (which creates a session) -> here.
export default async function ResetPasswordPage() {
  await requireUser("/reset-password");
  return <UpdatePasswordForm />;
}
