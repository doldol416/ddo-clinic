import { redirect } from "next/navigation";

// The old admin page now lives under Settings.
export default function AdminPage() {
  redirect("/settings");
}
