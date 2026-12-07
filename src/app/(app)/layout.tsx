import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { TopNav } from "@/components/top-nav";
import { BottomNav } from "@/components/bottom-nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Desktop-only "wide" view; every wide-specific class below is md: so phones are unaffected.
  const wide = (await cookies()).get("view_mode")?.value === "wide";

  return (
    <div className="flex min-h-svh flex-col" data-view={wide ? "wide" : "standard"}>
      <TopNav email={user?.email ?? null} wide={wide} />
      <main
        className={`mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-20 md:pb-6 ${wide ? "md:max-w-none md:px-8" : ""}`}
      >
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
