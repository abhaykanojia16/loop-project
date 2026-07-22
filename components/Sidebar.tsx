"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/inbox", label: "Inbox" },
  { href: "/trends", label: "Trends" },
  { href: "/ask", label: "Ask LOOP" },
  { href: "/reports", label: "Reports" }
];

export default function Sidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();

  return (
    <aside className="w-56 bg-brand-900 text-white min-h-screen flex flex-col p-4">
      <div className="text-xl font-bold mb-8">LOOP</div>
      <nav className="flex-1 space-y-1">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={`block px-3 py-2 rounded-lg text-sm ${
              pathname?.startsWith(l.href) ? "bg-brand-500" : "hover:bg-brand-600/50"
            }`}
          >
            {l.label}
          </Link>
        ))}
      </nav>
      <div className="text-xs text-gray-300 mb-2">
        {session?.user?.name} · {(session?.user as any)?.role}
      </div>
      <button
        onClick={() => signOut({ callbackUrl: "/login" })}
        className="text-xs text-left text-gray-300 hover:text-white"
      >
        Sign out
      </button>
    </aside>
  );
}
