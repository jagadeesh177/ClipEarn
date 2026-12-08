import type { Metadata } from "next";
import { ChatRoom } from "@/components/chat-room";
import { PageHeader } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Support Chat" };

export default function Page() {
  return (
    <>
      <PageHeader title="Support Chat" description="Answer clipper questions and appeals in #support." />
      <ChatRoom channels={["support", "general"]} />
    </>
  );
}
