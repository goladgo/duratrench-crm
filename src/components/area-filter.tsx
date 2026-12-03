import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { AREAS, type AreaKey } from "@/lib/areas";

// Row of area chips for quickly narrowing a list to wherever the rep is working today.
// Links keep every other query param (search, type, ...) and just swap `area`.
export function AreaFilter({
  basePath,
  current,
  params,
  counts,
}: {
  basePath: string;
  current: AreaKey | undefined;
  params: Record<string, string | undefined>;
  counts: Partial<Record<AreaKey, number>>;
}) {
  const href = (area?: AreaKey) => {
    const usp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "area") usp.set(k, v);
    if (area) usp.set("area", area);
    const qs = usp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 text-sm sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
      <Link href={href(undefined)} className="shrink-0">
        <Badge variant={!current ? "default" : "outline"}>All areas</Badge>
      </Link>
      {AREAS.map((a) => (
        <Link key={a.key} href={href(a.key)} className="shrink-0">
          <Badge variant={current === a.key ? "default" : "outline"}>
            {a.label} ({counts[a.key] ?? 0})
          </Badge>
        </Link>
      ))}
    </div>
  );
}
