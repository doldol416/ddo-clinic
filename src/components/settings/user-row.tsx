"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateUser } from "@/app/(clinic)/settings/doctors/actions";

type U = { id: string; email: string; full_name: string; role: "admin" | "doctor" | "staff"; active: boolean; is_shared: boolean; last_sign_in_at: string | null };

export function UserRow({ user, isMe }: { user: U; isMe: boolean }) {
  const router = useRouter();
  const [u, setU] = useState(user);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      method="post"
      className="grid gap-3 rounded-xl border border-border p-4 md:grid-cols-[1fr_1fr_auto]"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await updateUser(u.id, u).catch(() => ({ ok: false as const, error: "Check your internet." }));
        setMsg(r.ok ? { text: "Saved." } : { text: r.error, bad: true });
        setBusy(false);
        router.refresh();
      }}
    >
      <div className="flex flex-col gap-1">
        <span className="font-semibold break-all">{u.email}</span>
        <Input aria-label="Name" value={u.full_name} placeholder="Full name" onChange={(e) => setU({ ...u, full_name: e.target.value })} />
        <span className="text-sm text-muted-foreground">
          {u.last_sign_in_at ? `Last login ${new Date(u.last_sign_in_at).toLocaleDateString("en-PH", { timeZone: "Asia/Manila" })}` : "Never logged in"}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <select
          aria-label="Role"
          value={u.role}
          disabled={isMe}
          onChange={(e) => setU({ ...u, role: e.target.value as U["role"] })}
          className="h-12 rounded-lg border border-input px-3 text-lg"
        >
          <option value="admin">Admin (Doctor)</option>
          <option value="doctor">Doctor</option>
          <option value="staff">Staff</option>
        </select>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={u.active} disabled={isMe} onChange={(e) => setU({ ...u, active: e.target.checked })} className="size-5 accent-primary" />
          Active (can log in and open records)
        </label>
        {u.role === "doctor" && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={u.is_shared} onChange={(e) => setU({ ...u, is_shared: e.target.checked })} className="size-5 accent-primary" />
            Shared guest-doctor login (asks “Which doctor are you?”)
          </label>
        )}
      </div>
      <div className="flex flex-col justify-end gap-1">
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        {msg && <span className={msg.bad ? "text-sm text-destructive" : "text-sm text-primary"}>{msg.text}</span>}
      </div>
    </form>
  );
}
