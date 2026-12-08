import type { Metadata } from "next";
import { NotificationsPage } from "@/components/notifications-page";
import { requirePageUser } from "@/server/auth/guards";

export const metadata: Metadata = { title: "Notifications" };

export default async function Page({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const user = await requirePageUser("/manager/login");
  return <NotificationsPage userId={user.id} cursor={(await searchParams).cursor} />;
}
