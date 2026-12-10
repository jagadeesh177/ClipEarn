import { Card } from "@/components/ui/primitives";

const sections: { id: string; title: string; body: string[] }[] = [
  { id: "how", title: "How ClipEarn works", body: ["Brands fund campaigns with a budget and a CPM (dollars per 1,000 eligible views). You create clips that follow a campaign's brief, post them on your own verified account, and submit the link. Approved clips earn as their views grow."] },
  { id: "join", title: "Joining campaigns", body: ["Open Discover, pick a campaign, read the requirements, and click Join Campaign. Joining is free and you can join as many campaigns as you like. You must join before submitting."] },
  { id: "connect", title: "Connecting accounts", body: ["Go to Profile & Accounts → Add New Account. YouTube channels are connected by handle. TikTok and Instagram are connected by signing in with the platform (official OAuth) so we can read view counts for your videos."] },
  { id: "verify", title: "How verification works", body: ["We generate a one-time code like clipearn-81fa2b. Add it anywhere in your profile bio, wait about 20 seconds, then click Verify. We check your bio through the platform's API. Once verified the code expires and you can remove it.", "An account can only be verified by one ClipEarn user. Trying to claim someone else's account is flagged."] },
  { id: "submit", title: "Submitting clips", body: ["On the campaign page, choose a verified account and paste the full video URL. We detect the platform automatically and confirm with the platform that the video belongs to your connected account. Short links (vm.tiktok.com) aren't accepted — use the full URL."] },
  { id: "eligible", title: "What makes a clip eligible", body: ["It follows every campaign requirement, is posted on a verified account on an allowed platform, is public, and hasn't been submitted to the campaign before. A campaign manager reviews every clip — only APPROVED clips earn."] },
  { id: "views", title: "How views are counted", body: ["Approved clips are synced from the platform's official API about every 8 hours, and every reading is stored. Depending on the campaign, eligible views are counted from when you submitted (default), from approval, or for the video's lifetime, up to any per-clip cap. If a platform reports fewer views later, earned money is never clawed back, but new earnings start only once views pass the previous high."] },
  { id: "earnings", title: "How earnings are calculated", body: ["Earnings = new eligible views ÷ 1,000 × the campaign's CPM at that moment. Each credit is written to your earnings ledger with the rate used, so a later CPM change never alters what you already earned. Earnings stop when a campaign's budget is used up, or when it is paused or ended."] },
  { id: "payouts", title: "Payout rules", body: ["Each campaign may set a minimum number of approved views before its earnings unlock. Unlocked earnings can be withdrawn from the Earnings page once they reach the minimum payout amount. A platform fee (shown on the Earnings page) is deducted at withdrawal. Staff process payouts and record a transaction reference you can see in your history."] },
  { id: "prohibited", title: "Prohibited behaviour", body: ["Buying views, bots or engagement pods; reposting other clippers' clips; submitting videos you don't own; misleading or hateful content; ignoring a campaign's prohibited-content list."] },
  { id: "fraud", title: "Fraud rules", body: ["We flag duplicate videos, shared accounts, suspicious view spikes, deleted or private videos and repeated rejections for human review. Accounts are never banned automatically by one signal, but confirmed fraud leads to suspension or a ban and forfeiture of affected earnings. Financial records are always preserved."] },
  { id: "copyright", title: "Copyright", body: ["Only use source material the campaign provides or authorises. Don't include copyrighted music or footage the platform doesn't license for your use. Clips removed for copyright stop earning."] },
  { id: "appeal", title: "Appeals", body: ["If you think a rejection, flag or account action is wrong, email the ClipEarn team at clipearnbusiness@gmail.com with the submission link. A different manager will review it. Decisions and reasons are recorded in our audit log."] },
];

export function GuidelinesContent() {
  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <nav className="hidden lg:block">
        <ul className="sticky top-20 space-y-1 text-sm">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="block rounded-lg px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-fg">{s.title}</a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="space-y-4">
        {sections.map((s) => (
          <Card key={s.id} id={s.id} className="scroll-mt-20 p-6">
            <h2 className="font-semibold">{s.title}</h2>
            {s.body.map((p) => (
              <p key={p.slice(0, 20)} className="mt-2 text-sm leading-relaxed text-muted">{p}</p>
            ))}
          </Card>
        ))}
      </div>
    </div>
  );
}
