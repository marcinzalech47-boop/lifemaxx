type ProgressBarProps = {
  value: number;
};

export function ProgressBar({ value }: ProgressBarProps) {
  const normalizedValue = Math.max(0, Math.min(100, value));

  return (
    <div className="h-3 w-full overflow-hidden rounded-full bg-muted ring-1 ring-white/5">
      <div
        className="h-full rounded-full bg-accent transition-[width] duration-300"
        style={{ width: `${normalizedValue}%` }}
      />
    </div>
  );
}
