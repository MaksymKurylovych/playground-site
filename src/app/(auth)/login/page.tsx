import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/access";
import { LoginForm } from "../forms";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, string> = {
  "login-required": "Please sign in to open that app.",
  "auth-error": "That link is invalid or has expired. Please try again.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  if (await getUser()) redirect(next);
  const notice = typeof sp.notice === "string" ? NOTICES[sp.notice] : undefined;
  return <LoginForm next={next} notice={notice} />;
}
