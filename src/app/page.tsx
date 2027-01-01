import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import PixelHome from "@/components/landing/pixel/PixelHome";

// The public homepage. Signed-in students go straight to their dashboard.
export default async function LandingPage() {
  const { userId } = await auth();
  if (userId) redirect("/dashboard");
  return <PixelHome />;
}
