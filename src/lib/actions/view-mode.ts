"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

// Desktop-only preference: "wide" lets pages use the full window width instead of the centered
// column. Stored in a cookie (not localStorage) so the server renders the right width on the first
// paint, with no flash. Phones never show the toggle and ignore the setting below the md breakpoint.
export async function setViewMode(mode: "standard" | "wide"): Promise<void> {
  const jar = await cookies();
  jar.set("view_mode", mode === "wide" ? "wide" : "standard", {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  revalidatePath("/", "layout");
}
