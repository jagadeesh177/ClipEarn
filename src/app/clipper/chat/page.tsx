import type { Metadata } from "next";
import { ChatRoom } from "@/components/chat-room";
import { PageHeader } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "ClipEarn Chat" };

export default function ChatPage() {
  return (
    <>
      <PageHeader title="ClipEarn Chat" description="Talk with other clippers, or reach the team in #support. Messages are visible to all logged-in members." />
      <ChatRoom channels={["general", "support"]} />
    </>
  );
}
