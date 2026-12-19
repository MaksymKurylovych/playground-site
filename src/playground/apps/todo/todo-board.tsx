"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import * as actions from "./actions";

type Item = { id: string; text: string; done: boolean; sort_order: number };
type List = { id: string; name: string; items: Item[] };

type Op =
  | { type: "addList"; list: List }
  | { type: "renameList"; listId: string; name: string }
  | { type: "deleteList"; listId: string }
  | { type: "addItem"; listId: string; item: Item }
  | { type: "toggleItem"; itemId: string; done: boolean }
  | { type: "deleteItem"; itemId: string }
  | { type: "clearCompleted"; listId: string };

function reducer(lists: List[], op: Op): List[] {
  switch (op.type) {
    case "addList":
      return [...lists, op.list];
    case "renameList":
      return lists.map((l) => (l.id === op.listId ? { ...l, name: op.name } : l));
    case "deleteList":
      return lists.filter((l) => l.id !== op.listId);
    case "addItem":
      return lists.map((l) => (l.id === op.listId ? { ...l, items: [...l.items, op.item] } : l));
    case "toggleItem":
      return lists.map((l) => ({
        ...l,
        items: l.items.map((i) => (i.id === op.itemId ? { ...i, done: op.done } : i)),
      }));
    case "deleteItem":
      return lists.map((l) => ({ ...l, items: l.items.filter((i) => i.id !== op.itemId) }));
    case "clearCompleted":
      return lists.map((l) => (l.id === op.listId ? { ...l, items: l.items.filter((i) => !i.done) } : l));
  }
}

const tempId = () => `temp-${Math.random().toString(36).slice(2)}`;

export function TodoBoard({
  projectId,
  slug,
  initialLists,
}: {
  projectId: string;
  slug: string;
  initialLists: List[];
}) {
  const [lists, applyOptimistic] = useOptimistic(initialLists, reducer);
  const [activeId, setActiveId] = useState<string | null>(initialLists[0]?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [newList, setNewList] = useState("");
  const [newItem, setNewItem] = useState("");

  const active = lists.find((l) => l.id === activeId) ?? lists[0] ?? null;

  function run(op: Op, fn: () => Promise<{ error?: string; id?: string }>, onDone?: (id?: string) => void) {
    setError(null);
    startTransition(async () => {
      applyOptimistic(op);
      const res = await fn();
      if (res.error) setError(res.error);
      else onDone?.(res.id);
    });
  }

  function submitList(e: React.FormEvent) {
    e.preventDefault();
    const name = newList.trim();
    if (!name) return;
    setNewList("");
    const id = tempId();
    setActiveId(id);
    run({ type: "addList", list: { id, name, items: [] } }, () => actions.createList(slug, projectId, name), (realId) =>
      setActiveId(realId ?? null),
    );
  }

  function submitItem(e: React.FormEvent) {
    e.preventDefault();
    const text = newItem.trim();
    if (!text || !active || active.id.startsWith("temp-")) return;
    setNewItem("");
    const sortOrder = (active.items.at(-1)?.sort_order ?? 0) + 1;
    run({ type: "addItem", listId: active.id, item: { id: tempId(), text, done: false, sort_order: sortOrder } }, () =>
      actions.addItem(slug, active.id, text, sortOrder),
    );
  }

  function rename(list: List) {
    const name = window.prompt("Rename list", list.name)?.trim();
    if (!name || name === list.name) return;
    run({ type: "renameList", listId: list.id, name }, () => actions.renameList(slug, list.id, name));
  }

  function remove(list: List) {
    if (!window.confirm(`Delete "${list.name}" and all its items?`)) return;
    setActiveId(lists.find((l) => l.id !== list.id)?.id ?? null);
    run({ type: "deleteList", listId: list.id }, () => actions.deleteList(slug, list.id));
  }

  const remaining = active?.items.filter((i) => !i.done).length ?? 0;
  const completed = (active?.items.length ?? 0) - remaining;

  return (
    <div className="grid gap-6 md:grid-cols-[220px_1fr]">
      <aside className="space-y-3">
        <ul className="space-y-1">
          {lists.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => setActiveId(l.id)}
                className={cn(
                  "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm",
                  active?.id === l.id ? "bg-accent/15 font-medium text-accent" : "hover:bg-muted",
                )}
              >
                <span className="truncate">{l.name}</span>
                <span className="text-xs text-fg-muted">{l.items.filter((i) => !i.done).length}</span>
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={submitList} className="flex gap-2">
          <Input value={newList} onChange={(e) => setNewList(e.target.value)} placeholder="New list…" maxLength={100} />
          <Button type="submit" variant="secondary" aria-label="Add list">
            +
          </Button>
        </form>
      </aside>

      <section className="min-w-0 space-y-4">
        {error ? (
          <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}

        {!active ? (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-fg-muted">
            Create your first list to get started.
          </p>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <h2 className="min-w-0 flex-1 truncate text-xl font-semibold">{active.name}</h2>
              <Button variant="ghost" size="sm" onClick={() => rename(active)}>
                Rename
              </Button>
              <Button variant="ghost" size="sm" className="text-red-600" onClick={() => remove(active)}>
                Delete
              </Button>
            </div>

            <form onSubmit={submitItem} className="flex gap-2">
              <Input
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                placeholder="What needs doing?"
                maxLength={500}
                autoFocus
              />
              <Button type="submit">Add</Button>
            </form>

            <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
              {active.items.length === 0 ? <li className="p-4 text-sm text-fg-muted">Nothing here yet 🎉</li> : null}
              {active.items.map((item) => (
                <li key={item.id} className="group flex items-center gap-3 px-4 py-2.5">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[var(--accent)]"
                    checked={item.done}
                    disabled={item.id.startsWith("temp-")}
                    onChange={(e) => {
                      const done = e.target.checked;
                      run({ type: "toggleItem", itemId: item.id, done }, () => actions.toggleItem(slug, item.id, done));
                    }}
                    aria-label={`Mark "${item.text}" as ${item.done ? "not done" : "done"}`}
                  />
                  <span className={cn("flex-1 break-words text-sm", item.done && "text-fg-muted line-through")}>
                    {item.text}
                  </span>
                  <button
                    type="button"
                    disabled={item.id.startsWith("temp-")}
                    onClick={() =>
                      run({ type: "deleteItem", itemId: item.id }, () => actions.deleteItem(slug, item.id))
                    }
                    className="text-xs text-fg-muted opacity-0 transition-opacity hover:text-red-600 group-hover:opacity-100 focus:opacity-100"
                    aria-label={`Delete "${item.text}"`}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between text-xs text-fg-muted">
              <span>{remaining} left</span>
              {completed > 0 ? (
                <button
                  type="button"
                  className="hover:underline"
                  onClick={() =>
                    run({ type: "clearCompleted", listId: active.id }, () => actions.clearCompleted(slug, active.id))
                  }
                >
                  Clear {completed} completed
                </button>
              ) : null}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
