"use client";

import { buttonClasses } from "@/components/ui/button";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={`no-print ${buttonClasses("secondary", "sm")}`}>
      ⬇ PDF
    </button>
  );
}
