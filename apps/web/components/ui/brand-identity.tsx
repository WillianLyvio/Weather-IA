"use client";

import clsx from "clsx";
import Image from "next/image";
import { useState } from "react";

type BrandIdentityProps = {
  compact?: boolean;
  logoClassName?: string;
};

const LOGO_SRC = "/logo-nro-weather-ia.png";

export function BrandIdentity({ compact = false, logoClassName }: BrandIdentityProps) {
  const [logoError, setLogoError] = useState(false);

  return (
    <div className="flex items-center gap-3">
      {!logoError ? (
        <Image
          src={LOGO_SRC}
          alt="NRO Weather IA"
          width={compact ? 40 : 56}
          height={compact ? 40 : 56}
          className={clsx(
            "object-contain",
            compact ? "h-10 w-10 rounded-xl bg-white p-0.5" : "h-14 w-14",
            logoClassName
          )}
          onError={() => setLogoError(true)}
        />
      ) : (
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-nro-blue to-nro-teal text-sm font-bold text-white">
          BR
        </div>
      )}

      <div>
        <p className={clsx("font-semibold text-nro-navy", compact ? "text-sm" : "text-xl")}>NRO Weather IA</p>
        <p className={clsx("text-nro-blue", compact ? "text-xs" : "text-sm")}>Monitoramento BR-163</p>
      </div>
    </div>
  );
}
