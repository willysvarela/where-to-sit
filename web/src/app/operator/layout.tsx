import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/SignOutButton";

export default async function OperatorLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  return (
    <div className="min-h-screen bg-gray-950">
      <nav className="bg-gray-950 border-b border-gray-900">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between h-12">
          <span className="text-gray-500 text-sm font-medium">Where to Sit</span>
          <div className="flex items-center gap-4">
            <span className="text-gray-600 text-xs">{session.user.name}</span>
            <SignOutButton />
          </div>
        </div>
      </nav>
      {children}
    </div>
  );
}
