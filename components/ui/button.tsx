import type { ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  size?: "sm" | "md";
};

export function Button({ className = "", size = "md", ...props }: ButtonProps) {
  const sizing = size === "sm" ? "min-h-10 px-4 text-sm" : "min-h-12 px-5 text-sm";

  return (
    <button
      className={`inline-flex touch-manipulation items-center justify-center rounded-lg bg-accent font-semibold text-slate-950 transition hover:bg-emerald-300 active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-background disabled:pointer-events-none ${sizing} ${className}`}
      {...props}
    />
  );
}
