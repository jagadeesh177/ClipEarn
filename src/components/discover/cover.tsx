import { cn } from "@/lib/cn";

/** Campaign artwork, or a branded lettermark when the campaign has no image. */
export function Cover({ src, name, className, letterClass }: { src: string | null; name: string; className?: string; letterClass?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" loading="lazy" className={cn("object-cover", className)} />;
  }
  return (
    <div className={cn("flex items-center justify-center bg-gradient-to-br from-brand/30 via-surface-2 to-surface font-semibold text-brand", className)}>
      <span className={cn("text-2xl", letterClass)}>{name.trim().slice(0, 1).toUpperCase() || "?"}</span>
    </div>
  );
}
