"use client";

import clsx from "clsx";
import { Sprout } from "lucide-react";

type BrandIdentityProps = {
  compact?: boolean;
  logoClassName?: string;
};

export function BrandIdentity({ compact = false, logoClassName }: BrandIdentityProps) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={clsx(
          "flex items-center justify-center rounded-xl bg-gradient-to-br from-emerald-700 to-lime-500 text-white shadow-sm",
          compact ? "h-10 w-10" : "h-14 w-14",
          logoClassName
        )}
      >
        <Sprout className={compact ? "h-6 w-6" : "h-8 w-8"} />
      </div>

      <div>
        <p className={clsx("font-semibold text-nro-navy", compact ? "text-sm" : "text-xl")}>AgroClima Brasil IA</p>
        <p className={clsx("text-nro-blue", compact ? "text-xs" : "text-sm")}>Inteligência agroclimática nacional</p>
      </div>
    </div>
  );
}
