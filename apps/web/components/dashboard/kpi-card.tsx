interface KpiCardProps {
  title: string;
  value: string;
  subtitle: string;
  accent: "blue" | "teal" | "lime" | "navy";
}

const accentClasses: Record<KpiCardProps["accent"], string> = {
  blue: "from-nro-blue/20 to-nro-sky/20 text-nro-blue",
  teal: "from-nro-teal/20 to-nro-teal/5 text-nro-teal",
  lime: "from-nro-lime/35 to-nro-lime/10 text-[#778012]",
  navy: "from-nro-navy/20 to-nro-blue/10 text-nro-navy"
};

export function KpiCard({ title, value, subtitle, accent }: KpiCardProps) {
  return (
    <article className="glass-card rounded-2xl border border-white/60 p-4 shadow-card">
      <div className={`mb-3 rounded-xl bg-gradient-to-r px-3 py-2 text-sm font-semibold ${accentClasses[accent]}`}>
        {title}
      </div>
      <p className="text-3xl font-semibold text-nro-navy">{value}</p>
      <p className="mt-1 text-xs text-nro-blue">{subtitle}</p>
    </article>
  );
}
