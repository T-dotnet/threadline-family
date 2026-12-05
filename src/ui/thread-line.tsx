import type { ThreadContribution, ThreadContributorRole } from "../domain/thread-experience";
import { threadSummary } from "../domain/thread-experience";
import { cn } from "./utils";

const roleStyle: Record<ThreadContributorRole, { colour: string; offset: number }> = {
  parent: { colour: "var(--color-contributor-parent)", offset: 0 },
  child: { colour: "var(--color-contributor-child)", offset: -5 },
  school: { colour: "var(--color-contributor-school)", offset: 5 },
  clinician: { colour: "var(--color-contributor-clinician)", offset: 9 },
};

export function ThreadLine({ contributions, size = "strip", className, newContributionId }: { contributions: ThreadContribution[]; size?: "hero" | "strip" | "mark"; className?: string; newContributionId?: string | null }) {
  const width = size === "mark" ? 68 : 340;
  const height = size === "hero" ? 96 : size === "mark" ? 28 : 54;
  const visible = size === "mark" ? contributions.slice(-3) : contributions.slice(-12);
  const roles = [...new Set((visible.length ? visible : [{ role: "parent" as const }]).map((item) => item.role))];
  const x = (index: number) => visible.length < 2 ? width * 0.28 : 18 + (index / (visible.length - 1)) * (width - 44);
  const y = (role: ThreadContributorRole, index: number) => height / 2 + roleStyle[role].offset + Math.sin(index * 1.8) * (size === "mark" ? 1.5 : 3);
  const label = threadSummary(contributions);

  return <svg
    className={cn("thread-line", `thread-line-${size}`, className)}
    viewBox={`0 0 ${width} ${height}`}
    role="img"
    aria-label={label}
    preserveAspectRatio="none"
  >
    {roles.map((role, roleIndex) => {
      const points = Array.from({ length: 9 }, (_, index) => {
        const px = (index / 8) * width;
        const py = height / 2 + roleStyle[role].offset + Math.sin(index * 1.25 + roleIndex) * (size === "mark" ? 1.5 : 3);
        return `${px},${py}`;
      }).join(" ");
      return <polyline key={role} points={points} fill="none" stroke={roleStyle[role].colour} strokeWidth={size === "mark" ? 1.4 : 1.8} strokeLinecap="round" strokeLinejoin="round" opacity="0.78" />;
    })}
    {visible.length === 0 ? <circle cx={width * 0.28} cy={height / 2} r={size === "mark" ? 2.8 : 4} fill="var(--color-surface)" stroke={roleStyle.parent.colour} strokeWidth="1.8" /> : null}
    {visible.map((item, index) => <circle
      key={item.id}
      cx={x(index)}
      cy={y(item.role, index)}
      r={size === "mark" ? 2.2 : 3.8}
      fill={item.id === visible.at(-1)?.id ? "var(--color-surface)" : roleStyle[item.role].colour}
      stroke={roleStyle[item.role].colour}
      strokeWidth="1.8"
      className={item.id === newContributionId ? "thread-knot-new" : undefined}
    />)}
  </svg>;
}

export function ThreadMark({ contribution }: { contribution: ThreadContribution }) {
  return <ThreadLine contributions={[contribution]} size="mark" className="h-7 w-14 shrink-0" />;
}
