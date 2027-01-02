import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { createServiceClient } from "@/lib/supabase/server";
import DashboardNav from "@/components/dashboard/DashboardNav";
import DashboardAnimations from "@/components/dashboard/DashboardAnimations";
import TimezoneCookie from "@/components/dashboard/TimezoneCookie";
import ScrollOfWisdom from "@/components/scroll/ScrollOfWisdom";
import { pixelAppFontVars } from "@/components/pixel/fonts";
import "@/components/pixel/pixel-app.css";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const supabase = createServiceClient();
  const { data: dbUser } = await supabase
    .from("users")
    .select("total_xp, current_streak")
    .eq("clerk_id", userId)
    .single();

  return (
    <div className={`app-shell min-h-screen bg-slate-950 text-white relative ${pixelAppFontVars}`}>
      {/* The older dark look: pixel-grid floor, CRT scanlines, a top light
          pool, a corner vignette and the drifting colour blobs. A page redrawn
          in the Pixel arcade style (`.pxa-page`) hides this layer and fills
          the window itself; see components/pixel/pixel-app.css. */}
      <div className="app-classic-bg">
        <div className="fixed inset-0 pixel-grid opacity-70 pointer-events-none" />
        <div className="fixed inset-0 pixel-scanlines opacity-60 pointer-events-none" />
        <div className="fixed inset-0 dash-ambient pointer-events-none" />
        <div className="fixed inset-0 pixel-vignette pointer-events-none" />
        <DashboardAnimations />
      </div>
      {/* Daily Scroll of Wisdom — client component, self-fetches, shows once per day */}
      <ScrollOfWisdom />
      <TimezoneCookie />
      <div className="relative z-10">
        <DashboardNav totalXp={dbUser?.total_xp || 0} streak={dbUser?.current_streak || 0} />
        <main className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 max-w-6xl">{children}</main>
      </div>
    </div>
  );
}
