import type { ComponentType } from "react";
import type { Project } from "@/lib/types";

export type PlaygroundAppProps = {
  project: Project;
  /** null when the project is public and the visitor isn't signed in. */
  user: { id: string; email: string } | null;
};

type RegistryEntry = {
  name: string;
  description: string;
  /** Hint shown in the admin panel: does this app store per-user data? */
  needsAuth: boolean;
  load: () => Promise<{ default: ComponentType<PlaygroundAppProps> }>;
};

/**
 * Every playground app that lives in this codebase.
 * To add an app: create src/playground/apps/<key>/index.tsx, add one entry here,
 * add its tables via a migration, then create the project in /admin and pick the key.
 */
export const registry = {
  todo: {
    name: "Todo lists",
    description: "Per-user todo lists (reference app for user-scoped data).",
    needsAuth: true,
    load: () => import("./apps/todo"),
  },
  maintenance: {
    name: "Maintenance countdown",
    description: "Per-user recurring maintenance countdowns with push reminders.",
    needsAuth: true,
    load: () => import("./apps/maintenance"),
  },
  counter: {
    name: "Click counter",
    description: "Tiny client-only demo, works without login.",
    needsAuth: false,
    load: () => import("./apps/counter"),
  },
} satisfies Record<string, RegistryEntry>;

export type ComponentKey = keyof typeof registry;

export function getRegistryEntry(key: string | null | undefined): RegistryEntry | null {
  if (!key || !Object.hasOwn(registry, key)) return null;
  return registry[key as ComponentKey];
}

export const registryOptions = Object.entries(registry).map(([key, e]) => ({
  key,
  name: e.name,
  description: e.description,
  needsAuth: e.needsAuth,
}));
