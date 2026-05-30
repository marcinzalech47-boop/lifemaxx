import type { HTMLAttributes } from "react";

type CardProps = HTMLAttributes<HTMLDivElement>;

export function Card({ className = "", ...props }: CardProps) {
  return (
    <div
      className={`rounded-lg border border-white/10 bg-surface/90 p-4 shadow-glow backdrop-blur ${className}`}
      {...props}
    />
  );
}
