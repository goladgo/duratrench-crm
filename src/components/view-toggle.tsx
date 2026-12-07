"use client";

import { useTransition } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setViewMode } from "@/lib/actions/view-mode";

// Desktop top-bar button: switch between the centered column and the full-width layout.
export function ViewToggle({ wide }: { wide: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => setViewMode(wide ? "standard" : "wide"))}
      aria-pressed={wide}
      title={wide ? "Switch to the centered layout" : "Use the full window width"}
    >
      {wide ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
      {wide ? "Standard view" : "Wide view"}
    </Button>
  );
}
