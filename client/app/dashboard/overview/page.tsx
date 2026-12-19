import { redirect } from "next/navigation";

// The overview page was merged into the repositories list
export default function OverviewPage() {
  redirect("/dashboard");
}
