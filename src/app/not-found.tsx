import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
      <p className="text-6xl font-bold text-accent">404</p>
      <p className="text-fg-muted">This page wandered off.</p>
      <Link href="/" className="text-sm text-accent hover:underline">
        Go home
      </Link>
    </main>
  );
}
