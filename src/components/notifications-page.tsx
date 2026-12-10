import { Bell } from "lucide-react";
import Link from "next/link";
import { ActionButton } from "@/components/actions";
import { Card, EmptyState, PageHeader, buttonClass } from "@/components/ui/primitives";
import { dateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { listNotifications, unreadCount } from "@/server/services/notifications";

/** Shared notification center for clippers and staff (spec §78). */
export async function NotificationsPage({ userId, cursor }: { userId: string; cursor?: string }) {
  const [page, unread] = await Promise.all([listNotifications(userId, cursor, 30), unreadCount(userId)]);
  return (
    <>
      <PageHeader
        title="Notifications"
        description={unread ? `${unread} unread` : "You're all caught up."}
        action={unread > 0 ? <ActionButton endpoint="/api/notifications/read-all" success="All notifications marked as read">Mark all as read</ActionButton> : null}
      />
      <Card>
        {page.items.length === 0 ? (
          <EmptyState icon={<Bell size={22} />} title="No notifications yet" />
        ) : (
          <ul className="divide-y divide-border">
            {page.items.map((n) => (
              <li key={n.id} className={cn("flex gap-4 px-5 py-4", !n.readAt && "bg-brand/5")}>
                <span className={cn("mt-2 h-2 w-2 shrink-0 rounded-full", n.readAt ? "bg-border" : "bg-brand")} aria-label={n.readAt ? "Read" : "Unread"} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{n.title}</p>
                  <p className="text-sm text-muted">{n.message}</p>
                  <p className="mt-1 text-xs text-subtle">{dateTime(n.createdAt)}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  {n.link && <Link href={n.link} className="text-xs text-brand hover:underline">Open</Link>}
                  {!n.readAt && <ActionButton endpoint={`/api/notifications/${n.id}/read`} success="Marked as read" variant="ghost">Mark as read</ActionButton>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {page.nextCursor && (
        <div className="mt-4 text-center">
          <Link href={`?cursor=${page.nextCursor}`} className={buttonClass({ variant: "secondary" })}>Older</Link>
        </div>
      )}
    </>
  );
}
