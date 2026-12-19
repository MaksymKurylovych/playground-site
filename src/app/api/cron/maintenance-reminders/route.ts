import * as webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  countdownLabel,
  getStatus,
  stageToNotify,
  todayIn,
  type IntervalUnit,
  type NotifyStage,
} from "@/playground/apps/maintenance/due";

// Daily Vercel Cron (see vercel.json). Sends at most one grouped push per user per day.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Due = { id: string; name: string; stage: NotifyStage; daysLeft: number; slug: string };

function groupBy<T, K>(list: T[], key: (t: T) => K) {
  const map = new Map<K, T[]>();
  for (const item of list) {
    const k = key(item);
    map.set(k, [...(map.get(k) ?? []), item]);
  }
  return map;
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = process.env;
  if (!admin || !publicKey || !privateKey || !subject) {
    return Response.json({ error: "Push is not configured" }, { status: 503 });
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);

  // Mirror public.can_access_project(): published projects only, invite-only needs membership.
  const { data: projects } = await admin
    .from("projects")
    .select("id, slug, access_mode")
    .eq("component_key", "maintenance")
    .eq("status", "published");
  if (!projects?.length) return Response.json({ ok: true, users: 0, sent: 0 });
  const projectById = new Map(projects.map((p) => [p.id, p]));

  const inviteProjectIds = projects.filter((p) => p.access_mode === "invite").map((p) => p.id);
  const [{ data: subs }, { data: members }, { data: profiles }] = await Promise.all([
    admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth, time_zone"),
    inviteProjectIds.length
      ? admin.from("project_members").select("project_id, user_id").in("project_id", inviteProjectIds)
      : Promise.resolve({ data: [] as { project_id: string; user_id: string }[] }),
    admin.from("profiles").select("id, role, banned"),
  ]);
  if (!subs?.length) return Response.json({ ok: true, users: 0, sent: 0 });

  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
  const memberKeys = new Set((members ?? []).map((m) => `${m.project_id}:${m.user_id}`));
  const subsByUser = groupBy(subs, (s) => s.user_id);

  const { data: items } = await admin
    .from("maint_items")
    .select(
      "id, owner_id, project_id, name, interval_value, interval_unit, last_done_at, remind_days_before, last_notified_stage, last_notified_on",
    )
    .in("owner_id", [...subsByUser.keys()])
    .in("project_id", [...projectById.keys()]);

  let sent = 0;
  let users = 0;
  const failures: string[] = [];

  for (const [userId, userSubs] of subsByUser) {
    const profile = profileById.get(userId);
    if (!profile || profile.banned) continue;
    const today = todayIn(userSubs[0].time_zone || "UTC");

    const due: Due[] = [];
    for (const item of items ?? []) {
      if (item.owner_id !== userId) continue;
      const project = projectById.get(item.project_id)!;
      if (project.access_mode === "invite" && profile.role !== "admin" && !memberKeys.has(`${project.id}:${userId}`)) {
        continue;
      }
      const schedule = { ...item, interval_unit: item.interval_unit as IntervalUnit };
      const stage = stageToNotify(
        { ...schedule, last_notified_stage: item.last_notified_stage as NotifyStage | null },
        today,
      );
      if (stage) {
        due.push({ id: item.id, name: item.name, stage, daysLeft: getStatus(schedule, today).daysLeft, slug: project.slug });
      }
    }
    if (!due.length) continue;
    users++;

    due.sort((a, b) => a.daysLeft - b.daysLeft);
    const overdue = due.filter((d) => d.stage === "overdue").length;
    const payload = JSON.stringify({
      title: overdue ? `🔧 ${overdue} overdue maintenance item${overdue === 1 ? "" : "s"}` : "🔧 Maintenance coming up",
      body: due
        .slice(0, 5)
        .map((d) => `${d.name}: ${countdownLabel(d.daysLeft)}`)
        .concat(due.length > 5 ? [`+${due.length - 5} more`] : [])
        .join("\n"),
      url: `/playground/${due[0].slug}`,
      tag: "maintenance",
    });

    let delivered = false;
    for (const sub of userSubs) {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, {
          TTL: 60 * 60 * 12,
        });
        delivered = true;
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await admin.from("push_subscriptions").delete().eq("id", sub.id);
        } else {
          failures.push(`${status ?? "error"}: ${(e as Error).message}`.slice(0, 200));
        }
      }
    }

    // Only advance the reminder cycle if the user actually got the message.
    if (delivered) {
      await Promise.all(
        due.map((d) =>
          admin.from("maint_items").update({ last_notified_stage: d.stage, last_notified_on: today }).eq("id", d.id),
        ),
      );
    }
  }

  return Response.json({ ok: true, users, sent, failures: failures.slice(0, 10) });
}
