import type { Database } from "./database.types";

type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];

export const PROJECT_STATUSES = ["draft", "published", "archived"] as const;
export const ACCESS_MODES = ["public", "auth", "invite"] as const;
export const CV_SECTION_KINDS = ["experience", "education", "skills", "certifications", "projects", "custom"] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type AccessMode = (typeof ACCESS_MODES)[number];
export type CvSectionKind = (typeof CV_SECTION_KINDS)[number];
export type Role = "user" | "admin";

export type Profile = Omit<Tables<"profiles">, "role"> & { role: Role };
export type CvProfile = Omit<Tables<"cv_profile">, "links"> & { links: CvLink[] };
export type CvSection = Omit<Tables<"cv_sections">, "kind"> & { kind: CvSectionKind };
export type CvItem = Tables<"cv_items">;
export type Project = Omit<Tables<"projects">, "status" | "access_mode"> & {
  status: ProjectStatus;
  access_mode: AccessMode;
};
export type ProjectInvite = Tables<"project_invites">;
export type TodoList = Tables<"todo_lists">;
export type TodoItem = Tables<"todo_items">;

export type CvLink = { label: string; url: string };

export const ACCESS_MODE_LABELS: Record<AccessMode, string> = {
  public: "Public - no login",
  auth: "Login required - any signed-in user",
  invite: "Invite only - selected users",
};

/** Standard return shape for server actions used with useActionState. */
export type ActionState = { ok?: boolean; error?: string; message?: string };
