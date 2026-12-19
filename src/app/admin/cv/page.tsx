import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { getCv } from "@/lib/data";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatRange } from "@/lib/utils";
import { deleteCvItem, deleteCvSection } from "../actions";
import { CvItemForm, CvProfileForm, CvSectionForm } from "./cv-forms";

export const metadata: Metadata = { title: "CV" };

export default async function AdminCvPage() {
  await requireAdmin();
  const { profile, sections } = await getCv();

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">CV</h1>
        <Link href="/" className="text-sm text-accent hover:underline">
          View CV ↗
        </Link>
      </div>

      <CvProfileForm profile={profile} />

      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Sections</h2>
        {sections.map((section) => (
          <Card key={section.id} className="space-y-4">
            <details>
              <summary className="cursor-pointer select-none">
                <span className="font-semibold">{section.title}</span>{" "}
                <span className="text-xs text-fg-muted">
                  ({section.kind} · order {section.sort_order}) - edit section
                </span>
              </summary>
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <CvSectionForm section={section} />
                <form action={deleteCvSection}>
                  <input type="hidden" name="id" value={section.id} />
                  <Button variant="ghost" size="sm" className="text-red-600">
                    Delete section
                  </Button>
                </form>
              </div>
            </details>

            <ul className="space-y-2">
              {section.items.map((item) => (
                <li key={item.id} className="rounded-lg border border-border">
                  <details>
                    <summary className="flex cursor-pointer select-none items-center gap-2 p-3 text-sm">
                      <span className="font-medium">{item.title}</span>
                      {item.org ? <span className="text-fg-muted">· {item.org}</span> : null}
                      <span className="ml-auto text-xs text-fg-muted">
                        {formatRange(item.start_date, item.end_date, item.is_current)}
                      </span>
                    </summary>
                    <div className="space-y-3 border-t border-border p-3">
                      <CvItemForm sectionId={section.id} item={item} />
                      <form action={deleteCvItem}>
                        <input type="hidden" name="id" value={item.id} />
                        <Button variant="ghost" size="sm" className="text-red-600">
                          Delete item
                        </Button>
                      </form>
                    </div>
                  </details>
                </li>
              ))}
            </ul>

            <details className="rounded-lg border border-dashed border-border">
              <summary className="cursor-pointer select-none p-3 text-sm text-accent">+ Add item</summary>
              <div className="border-t border-border p-3">
                <CvItemForm sectionId={section.id} />
              </div>
            </details>
          </Card>
        ))}

        <Card>
          <h3 className="mb-3 font-semibold">Add section</h3>
          <CvSectionForm />
        </Card>
      </div>
    </div>
  );
}
