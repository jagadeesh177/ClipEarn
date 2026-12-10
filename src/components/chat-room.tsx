"use client";

import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, inputClass } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/cn";

interface Msg {
  id: string;
  body: string;
  createdAt: string;
  user: { username: string; avatarUrl: string | null; role: string };
}

/**
 * Persisted community/support chat with simple polling. The transport is isolated
 * here so it can be swapped for WebSockets/SSE without touching the data model.
 */
export function ChatRoom({ channels }: { channels: readonly string[] }) {
  const [channel, setChannel] = useState(channels[0]!);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    let last: string | undefined;
    setMessages([]);
    const load = async () => {
      try {
        const r = await api<{ messages: Msg[] }>(`/api/chat?channel=${channel}${last ? `&after=${last}` : ""}`);
        if (!alive || r.messages.length === 0) return;
        last = r.messages[r.messages.length - 1]!.id;
        setMessages((m) => [...m, ...r.messages.filter((x) => !m.some((y) => y.id === x.id))]);
      } catch {}
    };
    load();
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [channel]);

  useEffect(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), [messages.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    try {
      const r = await api<{ message: Msg }>("/api/chat", { body: { channel, body: text } });
      setMessages((m) => [...m, r.message]);
      setText("");
    } catch (x) {
      toast.error((x as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-12rem)] min-h-[420px] flex-col rounded-2xl border border-border bg-surface">
      <div className="flex gap-1 border-b border-border p-2">
        {channels.map((c) => (
          <button key={c} onClick={() => setChannel(c)} className={cn("rounded-lg px-3 py-1.5 text-sm", c === channel ? "bg-brand/10 text-brand" : "text-muted hover:bg-surface-2")}>
            #{c}
          </button>
        ))}
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 && <p className="pt-10 text-center text-sm text-muted">No messages in #{channel} yet. Say hi!</p>}
        {messages.map((m) => (
          <div key={m.id} className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold">{m.user.username.slice(0, 1)}</span>
            <div className="min-w-0">
              <p className="text-sm">
                <span className="font-medium">{m.user.username}</span>
                {m.user.role !== "CLIPPER" && <span className="ml-2 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-accent">{m.user.role}</span>}
                <span className="ml-2 text-xs text-muted">{timeAgo(m.createdAt)}</span>
              </p>
              <p className="whitespace-pre-wrap break-words text-sm text-fg/90">{m.body}</p>
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>
      <form onSubmit={send} className="flex gap-2 border-t border-border p-3">
        <input className={inputClass} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder={`Message #${channel}`} />
        <Button type="submit" aria-label="Send" loading={sending}>{!sending && <Send size={16} />}</Button>
      </form>
    </div>
  );
}
