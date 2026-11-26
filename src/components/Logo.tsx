import Link from "next/link";

const Logo = () => (
  <Link href="/" className="group leading-none">
    <span className="block origin-left bg-gradient-to-r from-emerald-500 to-sapphire-600 bg-clip-text pb-1 text-3xl font-black tracking-tighter text-transparent transition-transform duration-300 group-hover:scale-105 dark:from-emerald-300 dark:to-sapphire-400">
      Treng
    </span>
    <span className="block text-xs font-medium tracking-wide text-sapphire-700/70 dark:text-sapphire-200/60">
      Learn English easy!
    </span>
  </Link>
);

export default Logo;
