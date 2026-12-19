"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Example of a stateless, client-only playground app. */
export default function CounterApp() {
  const [count, setCount] = useState(0);
  return (
    <div className="flex flex-col items-center gap-4 py-8">
      <p className="text-6xl font-bold tabular-nums">{count}</p>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setCount((c) => c - 1)}>
          −1
        </Button>
        <Button onClick={() => setCount((c) => c + 1)}>+1</Button>
        <Button variant="ghost" onClick={() => setCount(0)}>
          Reset
        </Button>
      </div>
    </div>
  );
}
