"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type IconName =
  | "today"
  | "fridge"
  | "schedule"
  | "training"
  | "money"
  | "digital"
  | "weekly"
  | "sleep"
  | "weight"
  | "coach"
  | "alerts";

const items: Array<{ label: string; href: string; icon: IconName }> = [
  { label: "Today", href: "/", icon: "today" },
  { label: "Fridge", href: "/fridge", icon: "fridge" },
  { label: "Schedule", href: "/schedule", icon: "schedule" },
  { label: "Train", href: "/training", icon: "training" },
  { label: "Money", href: "/money", icon: "money" },
  { label: "Scroll", href: "/digital", icon: "digital" },
  { label: "Weekly", href: "/weekly-review", icon: "weekly" },
  { label: "Sleep", href: "/sleep-energy", icon: "sleep" },
  { label: "Weight", href: "/weight", icon: "weight" },
  { label: "Coach", href: "/coach", icon: "coach" },
  { label: "Alerts", href: "/settings/notifications", icon: "alerts" },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-background/95 px-2 pt-2 backdrop-blur-xl">
      <div className="mx-auto grid max-w-md grid-cols-11 gap-0.5">
        {items.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-[7px] font-semibold transition active:scale-[0.98] ${
                isActive
                  ? "bg-accent text-slate-950 shadow-[0_0_22px_rgba(57,229,140,0.22)]"
                  : "text-slate-400 hover:bg-muted hover:text-white"
              }`}
            >
              <NavIcon name={item.icon} />
              <span className="truncate leading-none">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function NavIcon({ name }: { name: IconName }) {
  const common = {
    className: "h-5 w-5",
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    strokeWidth: 2,
    viewBox: "0 0 24 24",
    "aria-hidden": true,
  };

  if (name === "fridge") {
    return (
      <svg {...common}>
        <rect x="6" y="3" width="12" height="18" rx="2" />
        <path d="M6 10h12M9 7v.01M9 14v.01" />
      </svg>
    );
  }

  if (name === "schedule") {
    return (
      <svg {...common}>
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M8 3v4M16 3v4M4 10h16M8 14h4M8 17h7" />
      </svg>
    );
  }

  if (name === "weight") {
    return (
      <svg {...common}>
        <path d="M6 8a6 6 0 0 1 12 0l1.4 10.2A2.5 2.5 0 0 1 16.9 21H7.1a2.5 2.5 0 0 1-2.5-2.8L6 8Z" />
        <path d="M9 8a3 3 0 0 1 6 0M12 8l2-2" />
      </svg>
    );
  }

  if (name === "training") {
    return (
      <svg {...common}>
        <path d="M4 12h16" />
        <path d="M7 8v8M17 8v8M2 10v4M22 10v4" />
      </svg>
    );
  }

  if (name === "sleep") {
    return (
      <svg {...common}>
        <path d="M4 14a7 7 0 0 0 10-9 7 7 0 1 1-10 9Z" />
        <path d="M17 14h3M16 18h4" />
      </svg>
    );
  }

  if (name === "money") {
    return (
      <svg {...common}>
        <path d="M4 7h16v10H4z" />
        <path d="M8 11h.01M16 13h.01" />
        <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
      </svg>
    );
  }

  if (name === "weekly") {
    return (
      <svg {...common}>
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M8 3v4M16 3v4M8 12h8M8 16h5" />
      </svg>
    );
  }

  if (name === "digital") {
    return (
      <svg {...common}>
        <rect x="7" y="3" width="10" height="18" rx="2" />
        <path d="M11 18h2" />
        <path d="M9.5 8.5c1.4-1.4 3.6-1.4 5 0" />
        <path d="M10.8 11.2c.7-.7 1.7-.7 2.4 0" />
      </svg>
    );
  }

  if (name === "coach") {
    return (
      <svg {...common}>
        <path d="M5 6.5A3.5 3.5 0 0 1 8.5 3h7A3.5 3.5 0 0 1 19 6.5v5A3.5 3.5 0 0 1 15.5 15H11l-4 4v-4.3A3.5 3.5 0 0 1 5 11.5v-5Z" />
        <path d="M9 8h6M9 11h4" />
      </svg>
    );
  }

  if (name === "alerts") {
    return (
      <svg {...common}>
        <path d="M18 9a6 6 0 0 0-12 0c0 7-2 7-2 9h16c0-2-2-2-2-9Z" />
        <path d="M10 21h4" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <path d="M4 18h16" />
      <path d="M7 18V9" />
      <path d="M12 18V5" />
      <path d="M17 18v-6" />
    </svg>
  );
}
