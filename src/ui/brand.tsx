import { cn } from "./utils";

export function ThreadlineLogo({ inverse = false, className }: { inverse?: boolean; className?: string }) {
  return <img src={inverse ? "/logo/threadline-logo-white.svg" : "/logo/threadline-logo.svg"} alt="Threadline" className={cn("block h-auto", className)} />;
}
