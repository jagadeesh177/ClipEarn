import { redirect } from "next/navigation";

/** The old "My Submissions" list was replaced by Completed Campaigns; keep old links working. */
export default function MySubmissions() {
  redirect("/clipper/my-campaigns");
}
