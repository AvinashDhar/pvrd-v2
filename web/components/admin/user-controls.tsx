"use client";

import { NotifyForm } from "@/components/admin/notify-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deleteCatalogueUser, setUserStatus } from "@/lib/actions/users";

const effects: Record<string, string> = {
  active: "This person can sign in, request quotations, and use their account.",
  pending: "This person cannot sign in until you approve the account.",
  inactive: "This person is signed out and cannot sign in until you activate the account.",
  blocked: "This person is signed out. Sign-in stays closed until you unblock them.",
};

export function UserAccess({
  id,
  status,
  blockReason,
}: {
  id: string;
  status: string;
  blockReason?: string | null;
}) {
  return (
    <div className="grid gap-3">
      <p className="text-sm leading-relaxed text-muted-foreground">{effects[status] ?? "Update what this account is allowed to do."}</p>
      {status === "blocked" && blockReason ? (
        <p className="rounded-lg bg-[#fdecec] px-3 py-2 text-sm text-[#c24141]">Blocked: {blockReason}</p>
      ) : null}

      {status === "pending" ? (
        <NotifyForm action={setUserStatus}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value="active" />
          <Button type="submit" className="w-full">
            Approve account
          </Button>
        </NotifyForm>
      ) : null}

      {status === "inactive" || status === "blocked" ? (
        <NotifyForm action={setUserStatus} confirm="Allow this account to sign in again?">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value="active" />
          <Button type="submit" className="w-full">
            {status === "blocked" ? "Unblock account" : "Activate account"}
          </Button>
        </NotifyForm>
      ) : null}

      {status === "active" ? (
        <NotifyForm
          action={setUserStatus}
          confirm="Deactivate this account? They will be signed out and cannot sign in until you activate them."
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value="inactive" />
          <Button type="submit" variant="outline" className="w-full">
            Deactivate
          </Button>
        </NotifyForm>
      ) : null}

      {status !== "blocked" ? (
        <NotifyForm action={setUserStatus} confirm="Block this account? They will be signed out immediately." className="grid gap-2">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value="blocked" />
          <Input name="reason" aria-label="Block reason" placeholder="Why is this account blocked?" required minLength={3} maxLength={240} />
          <Button type="submit" variant="destructive" className="w-full">
            Block account
          </Button>
        </NotifyForm>
      ) : null}

      <NotifyForm action={deleteCatalogueUser} confirm="Delete this user? Their sessions, photo, and account record are removed. This cannot be undone.">
        <input type="hidden" name="id" value={id} />
        <Button type="submit" variant="ghost" className="w-full text-destructive">
          Delete user
        </Button>
      </NotifyForm>
    </div>
  );
}
