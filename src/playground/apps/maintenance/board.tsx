"use client";

import { useMemo, useOptimistic, useState, useSyncExternalStore, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import * as actions from "./actions";
import { countdownLabel, getStatus, INTERVAL_UNITS, todayIn, type DueState, type IntervalUnit } from "./due";
import { PushToggle } from "./push";

export type Category = { id: string; name: string; emoji: string | null; sort_order: number };
export type Log = { id: string; done_at: string; note: string };
export type Item = {
  id: string;
  category_id: string | null;
  name: string;
  notes: string;
  interval_value: number;
  interval_unit: IntervalUnit;
  last_done_at: string;
  remind_days_before: number;
  logs: Log[];
};

const STATE_STYLE: Record<DueState, { text: string; bar: string; dot: string }> = {
  ok: { text: "text-fg-muted", bar: "bg-emerald-500", dot: "bg-emerald-500" },
  soon: { text: "text-amber-600 dark:text-amber-400", bar: "bg-amber-500", dot: "bg-amber-500" },
  due: { text: "font-semibold text-amber-600 dark:text-amber-400", bar: "bg-amber-500", dot: "bg-amber-500" },
  overdue: { text: "font-semibold text-red-600 dark:text-red-400", bar: "bg-red-500", dot: "bg-red-500" },
};

const STATE_RANK: Record<DueState, number> = { overdue: 0, due: 1, soon: 2, ok: 3 };

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shortFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const fmtDate = (d: string) => dateFmt.format(new Date(`${d}T00:00:00Z`));
/** "7 Jun" within the current year, "7 Jun 2027" otherwise. */
const fmtShort = (d: string, today: string) =>
  (d.slice(0, 4) === today.slice(0, 4) ? shortFmt : dateFmt).format(new Date(`${d}T00:00:00Z`));

const unitLabel = (n: number, u: IntervalUnit) => `${n} ${u}${n === 1 ? "" : "s"}`;
const UNIT_SHORT: Record<IntervalUnit, string> = { day: "d", week: "wk", month: "mo", year: "yr" };

/** Local "today", re-evaluated every minute so countdowns roll over at midnight. Null during SSR. */
function useToday() {
  return useSyncExternalStore(
    (onChange) => {
      const t = setInterval(onChange, 60_000);
      return () => clearInterval(t);
    },
    () => todayIn(),
    () => null,
  );
}

type Op = { type: "done"; itemId: string; log: Log } | { type: "deleteItem"; itemId: string };

function reducer(items: Item[], op: Op): Item[] {
  if (op.type === "deleteItem") return items.filter((i) => i.id !== op.itemId);
  return items.map((i) =>
    i.id === op.itemId
      ? {
          ...i,
          last_done_at: op.log.done_at > i.last_done_at ? op.log.done_at : i.last_done_at,
          logs: [op.log, ...i.logs].sort((a, b) => b.done_at.localeCompare(a.done_at)),
        }
      : i,
  );
}

export function MaintenanceBoard({
  slug,
  projectId,
  categories,
  items: initialItems,
  vapidPublicKey,
}: {
  slug: string;
  projectId: string;
  categories: Category[];
  items: Item[];
  vapidPublicKey: string | null;
}) {
  const today = useToday();
  const [items, applyOptimistic] = useOptimistic(initialItems, reducer);
  const [filter, setFilter] = useState<string>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [managingCategories, setManagingCategories] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const rows = useMemo(() => {
    if (!today) return [];
    return items
      .map((item) => ({ item, status: getStatus(item, today) }))
      .sort(
        (a, b) =>
          STATE_RANK[a.status.state] - STATE_RANK[b.status.state] ||
          a.status.daysLeft - b.status.daysLeft ||
          a.item.name.localeCompare(b.item.name),
      );
  }, [items, today]);

  const counts = useMemo(() => {
    const c = { overdue: 0, due: 0, soon: 0 };
    rows.forEach(({ status }) => status.state !== "ok" && c[status.state]++);
    return c;
  }, [rows]);

  const visible = rows.filter(
    ({ item }) =>
      filter === "all" || (filter === "none" ? !item.category_id : item.category_id === filter),
  );

  function run(op: Op | null, fn: () => Promise<{ error?: string }>) {
    setError(null);
    startTransition(async () => {
      if (op) applyOptimistic(op);
      const res = await fn();
      if (res.error) setError(res.error);
    });
  }

  if (!today) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;

  return (
    <div className="space-y-4">
      {/* Summary + actions */}
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm">
          {items.length === 0 ? (
            <span className="text-fg-muted">Nothing tracked yet</span>
          ) : counts.overdue + counts.due + counts.soon === 0 ? (
            <span className="text-emerald-600 dark:text-emerald-400">✓ All good</span>
          ) : (
            <>
              {counts.overdue ? <span className="font-semibold text-red-600 dark:text-red-400">{counts.overdue} overdue</span> : null}
              {counts.overdue && counts.due + counts.soon ? " · " : null}
              {counts.due ? <span className="font-semibold text-amber-600 dark:text-amber-400">{counts.due} due today</span> : null}
              {counts.due && counts.soon ? " · " : null}
              {counts.soon ? <span className="text-amber-600 dark:text-amber-400">{counts.soon} due soon</span> : null}
            </>
          )}
        </p>
        <PushToggle vapidPublicKey={vapidPublicKey} />
        <Button size="sm" onClick={() => setEditing("new")}>
          + Item
        </Button>
      </div>

      {/* Category filter */}
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        <Chip active={filter === "all"} onClick={() => setFilter("all")}>
          All <span className="text-fg-muted">{items.length}</span>
        </Chip>
        {categories.map((c) => (
          <Chip key={c.id} active={filter === c.id} onClick={() => setFilter(c.id)}>
            {c.emoji ? `${c.emoji} ` : ""}
            {c.name} <span className="text-fg-muted">{items.filter((i) => i.category_id === c.id).length}</span>
          </Chip>
        ))}
        {items.some((i) => !i.category_id) && categories.length ? (
          <Chip active={filter === "none"} onClick={() => setFilter("none")}>
            Other <span className="text-fg-muted">{items.filter((i) => !i.category_id).length}</span>
          </Chip>
        ) : null}
        <Chip active={managingCategories} onClick={() => setManagingCategories((v) => !v)}>
          ✎ Categories
        </Chip>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}

      {managingCategories ? (
        <CategoryManager slug={slug} projectId={projectId} categories={categories} onError={setError} />
      ) : null}

      {editing ? (
        <ItemForm
          slug={slug}
          projectId={projectId}
          categories={categories}
          item={editing === "new" ? null : editing}
          defaultCategory={filter !== "all" && filter !== "none" ? filter : ""}
          today={today}
          onClose={() => setEditing(null)}
        />
      ) : null}

      {/* Items */}
      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-fg-muted">
          {items.length === 0
            ? "Add something you need to do regularly - an oil change, a filter, a check-up…"
            : "Nothing in this category."}
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {visible.map(({ item, status }) => {
            const style = STATE_STYLE[status.state];
            const cat = item.category_id ? catById.get(item.category_id) : null;
            const open = openId === item.id;
            return (
              <li key={item.id}>
                <div className="flex items-center gap-2.5 px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? null : item.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    aria-expanded={open}
                  >
                    <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", style.dot)} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {cat?.emoji ? `${cat.emoji} ` : ""}
                        {item.name}
                      </span>
                      <span className="block truncate text-xs text-fg-muted">
                        every {item.interval_value} {UNIT_SHORT[item.interval_unit]} · due {fmtShort(status.dueDate, today)}
                      </span>
                    </span>
                    <span className={cn("shrink-0 text-right text-sm tabular-nums", style.text)}>
                      {countdownLabel(status.daysLeft)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      run(
                        { type: "done", itemId: item.id, log: { id: `temp-${item.id}`, done_at: today, note: "" } },
                        () => actions.markDone(slug, item.id, today, ""),
                      )
                    }
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border text-base hover:border-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-600"
                    aria-label={`Mark "${item.name}" done today`}
                    title="Done today"
                  >
                    ✓
                  </button>
                </div>
                <div className="h-0.5 bg-muted">
                  <div className={cn("h-full transition-all", style.bar)} style={{ width: `${status.progress * 100}%` }} />
                </div>
                {open ? (
                  <ItemDetails
                    slug={slug}
                    item={item}
                    today={today}
                    onEdit={() => {
                      setEditing(item);
                      setOpenId(null);
                    }}
                    onDelete={() => {
                      if (!window.confirm(`Delete "${item.name}" and its history?`)) return;
                      run({ type: "deleteItem", itemId: item.id }, () => actions.deleteItem(slug, item.id));
                    }}
                    run={run}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs",
        active ? "border-accent bg-accent/15 text-accent" : "border-border hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

function ItemDetails({
  slug,
  item,
  today,
  onEdit,
  onDelete,
  run,
}: {
  slug: string;
  item: Item;
  today: string;
  onEdit: () => void;
  onDelete: () => void;
  run: (op: Op | null, fn: () => Promise<{ error?: string }>) => void;
}) {
  const [doneAt, setDoneAt] = useState(today);
  const [note, setNote] = useState("");

  return (
    <div className="space-y-3 bg-muted/40 px-3 py-3 text-sm">
      {item.notes ? <p className="whitespace-pre-wrap text-fg-muted">{item.notes}</p> : null}
      <p className="text-xs text-fg-muted">
        Every {unitLabel(item.interval_value, item.interval_unit)} · last done {fmtDate(item.last_done_at)} · remind{" "}
        {item.remind_days_before ? `${item.remind_days_before} day${item.remind_days_before === 1 ? "" : "s"} before` : "on the due day"}
      </p>

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run({ type: "done", itemId: item.id, log: { id: `temp-${Date.now()}`, done_at: doneAt, note } }, () =>
            actions.markDone(slug, item.id, doneAt, note),
          );
          setNote("");
        }}
      >
        <Input
          type="date"
          value={doneAt}
          max={today}
          onChange={(e) => setDoneAt(e.target.value)}
          className="h-9 w-auto"
          aria-label="Done on"
          required
        />
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (optional)"
          maxLength={500}
          className="h-9 min-w-32 flex-1"
        />
        <Button type="submit" size="sm">
          ✓ Log done
        </Button>
      </form>

      {item.logs.length ? (
        <div>
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-fg-muted">History</p>
          <ul className="space-y-1">
            {item.logs.map((log) => (
              <li key={log.id} className="group flex items-center gap-2 text-xs">
                <span className="tabular-nums">{fmtDate(log.done_at)}</span>
                <span className="min-w-0 flex-1 truncate text-fg-muted">{log.note}</span>
                {item.logs.length > 1 && !log.id.startsWith("temp-") ? (
                  <button
                    type="button"
                    className="text-fg-muted opacity-60 hover:text-red-600 hover:opacity-100"
                    onClick={() => {
                      if (window.confirm(`Remove the entry from ${fmtDate(log.done_at)}?`))
                        run(null, () => actions.deleteLog(slug, item.id, log.id));
                    }}
                    aria-label={`Remove entry from ${fmtDate(log.done_at)}`}
                  >
                    ✕
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex gap-2">
        <Button variant="secondary" size="sm" onClick={onEdit}>
          Edit
        </Button>
        <Button variant="ghost" size="sm" className="text-red-600" onClick={onDelete}>
          Delete
        </Button>
      </div>
    </div>
  );
}

function ItemForm({
  slug,
  projectId,
  categories,
  item,
  defaultCategory,
  today,
  onClose,
}: {
  slug: string;
  projectId: string;
  categories: Category[];
  item: Item | null;
  defaultCategory: string;
  today: string;
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit(formData: FormData) {
    const input: actions.ItemInput = {
      name: String(formData.get("name") ?? ""),
      notes: String(formData.get("notes") ?? ""),
      category_id: String(formData.get("category_id") ?? ""),
      interval_value: String(formData.get("interval_value") ?? ""),
      interval_unit: String(formData.get("interval_unit") ?? "month") as IntervalUnit,
      last_done_at: String(formData.get("last_done_at") ?? today),
      remind_days_before: String(formData.get("remind_days_before") ?? "0"),
    };
    setError(null);
    startTransition(async () => {
      const res = await actions.saveItem(slug, projectId, item?.id ?? null, input);
      if (res.error) setError(res.error);
      else onClose();
    });
  }

  return (
    <form action={submit} className="space-y-3 rounded-xl border border-accent/40 bg-surface p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{item ? "Edit item" : "New item"}</h3>
        <button type="button" onClick={onClose} className="text-sm text-fg-muted hover:text-fg" aria-label="Close">
          ✕
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Input name="name" placeholder="e.g. Oil change" defaultValue={item?.name} required maxLength={80} autoFocus />
        <Select name="category_id" defaultValue={item ? (item.category_id ?? "") : defaultCategory} aria-label="Category">
          <option value="">No category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.emoji ? `${c.emoji} ` : ""}
              {c.name}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2 text-sm">
        <span className="text-fg-muted">Every</span>
        <Input
          name="interval_value"
          type="number"
          inputMode="numeric"
          min={1}
          max={1000}
          defaultValue={item?.interval_value ?? 6}
          required
          aria-label="Interval"
        />
        <Select name="interval_unit" defaultValue={item?.interval_unit ?? "month"} aria-label="Interval unit">
          {INTERVAL_UNITS.map((u) => (
            <option key={u} value={u}>
              {u}s
            </option>
          ))}
        </Select>
        <span className="text-fg-muted">Last done</span>
        <Input
          name="last_done_at"
          type="date"
          max={today}
          defaultValue={item?.last_done_at ?? today}
          required
          className="col-span-2"
          aria-label="Last done"
        />
        <span className="text-fg-muted">Remind</span>
        <Input
          name="remind_days_before"
          type="number"
          inputMode="numeric"
          min={0}
          max={365}
          defaultValue={item?.remind_days_before ?? 7}
          required
          aria-label="Remind days before"
        />
        <span className="text-fg-muted">days before</span>
      </div>
      <Textarea name="notes" placeholder="Notes (optional) - e.g. 5W-30, part number" defaultValue={item?.notes} rows={2} className="min-h-0 font-sans" maxLength={1000} />
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : item ? "Save" : "Add item"}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function CategoryManager({
  slug,
  projectId,
  categories,
  onError,
}: {
  slug: string;
  projectId: string;
  categories: Category[];
  onError: (e: string | null) => void;
}) {
  const [pending, startTransition] = useTransition();

  function save(id: string | null, formData: FormData, form?: HTMLFormElement) {
    onError(null);
    startTransition(async () => {
      const res = await actions.saveCategory(slug, projectId, id, {
        name: String(formData.get("name") ?? ""),
        emoji: String(formData.get("emoji") ?? ""),
      });
      if (res.error) onError(res.error);
      else form?.reset();
    });
  }

  return (
    <div className="space-y-2 rounded-xl border border-border bg-surface p-3">
      <h3 className="text-sm font-semibold">Categories</h3>
      <p className="text-xs text-fg-muted">Deleting a category keeps its items (they move to &quot;Other&quot;).</p>
      <ul className="space-y-1.5">
        {categories.map((c) => (
          <li key={c.id}>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                save(c.id, new FormData(e.currentTarget));
              }}
            >
              <Input name="emoji" defaultValue={c.emoji ?? ""} className="h-9 w-14 text-center" maxLength={8} aria-label="Emoji" />
              <Input name="name" defaultValue={c.name} className="h-9" required maxLength={40} aria-label="Name" />
              <Button type="submit" size="sm" variant="secondary" disabled={pending}>
                Save
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-red-600"
                disabled={pending}
                onClick={() => {
                  if (!window.confirm(`Delete category "${c.name}"?`)) return;
                  startTransition(async () => {
                    const res = await actions.deleteCategory(slug, c.id);
                    if (res.error) onError(res.error);
                  });
                }}
              >
                ✕
              </Button>
            </form>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save(null, new FormData(e.currentTarget), e.currentTarget);
        }}
      >
        <Input name="emoji" placeholder="🚗" className="h-9 w-14 text-center" maxLength={8} aria-label="Emoji" />
        <Input name="name" placeholder="New category, e.g. Car" className="h-9" required maxLength={40} aria-label="Name" />
        <Button type="submit" size="sm" disabled={pending}>
          Add
        </Button>
      </form>
    </div>
  );
}
