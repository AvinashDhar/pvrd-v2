"use client";

import type { ReactNode } from "react";
import { logoutUser } from "@/lib/actions/account";

export function LogoutButton({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <form action={logoutUser}>
      <button type="submit" className={className}>
        {children ?? "Logout"}
      </button>
    </form>
  );
}
