import { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { Inter } from "next/font/google";
import { motion } from "motion/react";

import Logo from "@/components/Logo";
import UpdateBanner from "@/components/UpdateBanner";
import { useAppState } from "@/lib/store";

const inter = Inter({ subsets: ["latin", "cyrillic"] });

const CardsIcon = () => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} className="h-4 w-4" aria-hidden>
    <rect x="3" y="5.5" width="10.5" height="11.5" rx="2" />
    <path d="M6.5 3h8.5a2 2 0 0 1 2 2v9.5" strokeLinecap="round" />
  </svg>
);

const NAV = [
  { href: "/", label: "Learn" },
  { href: "/account", label: "Account" },
] as const;

const Layout = ({ children }: { children: ReactNode }) => {
  const { pathname } = useRouter();
  const { profile } = useAppState();

  return (
    <div className={`${inter.className} flex min-h-screen flex-col`}>
      <header className="sticky top-0 z-30 border-b border-black/5 bg-white/70 backdrop-blur-md dark:border-white/10 dark:bg-slate-900/70">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 px-4 py-3">
          <Logo />

          <nav
            aria-label="Main"
            className="flex items-center gap-1 rounded-full bg-gray-200/70 p-1 ring-1 ring-inset ring-black/5 dark:bg-slate-800 dark:ring-white/10"
          >
            {NAV.map(({ href, label }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className="relative flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium text-gray-600 outline-none transition-colors hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-sapphire-500 aria-[current=page]:text-sapphire-700 dark:text-gray-300 dark:hover:text-white dark:aria-[current=page]:text-white"
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active"
                      className="absolute inset-0 rounded-full bg-white shadow-sm ring-1 ring-black/5 dark:bg-sapphire-600 dark:ring-white/10"
                      transition={{ type: "spring", stiffness: 500, damping: 38 }}
                    />
                  )}
                  <span className="relative flex items-center gap-2">
                    {href === "/account" ? (
                      <span
                        aria-hidden
                        className="-ml-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-sapphire-100 text-sm leading-none dark:bg-sapphire-900"
                      >
                        {profile.avatar}
                      </span>
                    ) : (
                      <CardsIcon />
                    )}
                    {label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <UpdateBanner />

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-8 pt-6">{children}</main>
    </div>
  );
};

export default Layout;
