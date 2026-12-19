import Link from "next/link";
import { getProfile } from "@/lib/auth/session";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonClasses } from "@/components/ui/button";

export async function SiteHeader() {
  const profile = await getProfile();

  return (
    <header className="no-print sticky top-0 z-30 border-b border-border bg-bg/80 backdrop-blur">
      <nav className="mx-auto flex h-14 max-w-5xl items-center gap-1 px-4">
        <Link href="/" className="mr-3 font-semibold tracking-tight">
          ✦ <span className="hidden sm:inline">home</span>
        </Link>
        <Link href="/" className="rounded-lg px-3 py-1.5 text-sm hover:bg-muted">
          CV
        </Link>
        <Link href="/playground" className="rounded-lg px-3 py-1.5 text-sm hover:bg-muted">
          Playground
        </Link>
        {profile?.role === "admin" ? (
          <Link href="/admin" className="rounded-lg px-3 py-1.5 text-sm text-accent hover:bg-muted">
            Admin
          </Link>
        ) : null}
        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          {profile ? (
            <>
              <Link href="/account" className="max-w-40 truncate rounded-lg px-3 py-1.5 text-sm hover:bg-muted">
                {profile.display_name || profile.email}
              </Link>
              <form action="/auth/signout" method="post">
                <button className={buttonClasses("ghost", "sm")}>Sign out</button>
              </form>
            </>
          ) : (
            <Link href="/login" className={buttonClasses("secondary", "sm")}>
              Sign in
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="no-print mt-auto border-t border-border py-6 text-center text-xs text-fg-muted">
      Built with Next.js & Supabase · © {new Date().getFullYear()}
    </footer>
  );
}
