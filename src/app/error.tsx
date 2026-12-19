"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
      <p className="text-2xl font-semibold">Something went wrong</p>
      <p className="max-w-md text-sm text-fg-muted">{error.digest ? `Error id: ${error.digest}` : error.message}</p>
      <Button onClick={() => retry()}>Try again</Button>
    </main>
  );
}
