import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Loader2 } from "lucide-react";
import { CHANNELS } from "@shared/channels";
import { useAuth } from "@/lib/auth";
import { LanguageToggle, useLocale } from "@/lib/i18n";
import { ChannelMark } from "@/components/channel-mark";
import { Button } from "@/components/ui/button";

const CHANNEL_ORDER = ["whatsapp", "telegram", "messenger", "instagram"] as const;

export default function LoginPage() {
  const { login } = useAuth();
  const { t, dir } = useLocale();
  const [, setLocation] = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { homePath } = await login(username, password);
      setLocation(homePath);
    } catch (err: any) {
      setError(err.message || t("login.error"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div dir={dir} className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <main className="relative flex items-center justify-center p-6 sm:p-10">
        <div className="absolute top-4 end-4"><LanguageToggle /></div>
        <div className="w-full max-w-sm">
          <Link href="/" className="mb-10 flex items-center gap-3">
            <svg width="40" height="40" viewBox="0 0 36 36" aria-hidden>
              <rect width="36" height="36" rx="10" fill="hsl(var(--primary))" />
              <path d="M10 12.5a3.5 3.5 0 0 1 3.5-3.5h9a3.5 3.5 0 0 1 3.5 3.5v5a3.5 3.5 0 0 1-3.5 3.5H16l-4 3v-3.4a3.5 3.5 0 0 1-2-3.1z" fill="#16183A" />
            </svg>
            <span className="font-display text-xl font-semibold">NexusFlow</span>
          </Link>

          <h1 className="text-[28px] leading-tight">{t("login.title")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t("login.subtitle")}</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">{t("login.username")}</span>
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required dir="ltr" autoComplete="username" autoFocus
                className="h-11 w-full rounded-xl border bg-card px-3.5 text-left outline-none transition-colors focus:border-ring" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">{t("login.password")}</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required dir="ltr" autoComplete="current-password"
                className="h-11 w-full rounded-xl border bg-card px-3.5 text-left outline-none transition-colors focus:border-ring" />
            </label>

            {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

            <Button type="submit" disabled={loading} className="h-11 w-full text-[15px]">
              {loading ? <Loader2 className="animate-spin" /> : t("login.submit")}
            </Button>
          </form>

          <div className="mt-6 flex justify-between text-sm text-muted-foreground">
            <Link href="/forgot-password" className="hover:text-foreground">{t("login.forgot")}</Link>
            <Link href="/register" className="hover:text-foreground">{t("login.register")}</Link>
          </div>
        </div>
      </main>

      <aside className="relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between" aria-hidden>
        <div className="flex gap-2">
          {CHANNEL_ORDER.map(id => <ChannelMark key={id} platform={id} size={40} />)}
        </div>
        <div className="max-w-md">
          <p className="font-display text-[34px] font-semibold leading-[1.35]" style={{ color: "hsl(var(--sidebar-accent-foreground))" }}>
            {t("login.hero")}
          </p>
          <p className="mt-4 text-[15px] leading-relaxed opacity-75">
            {t("login.heroSub")}
          </p>
        </div>
        <ul className="space-y-2.5 text-sm">
          {[
            { id: "instagram" as const, name: "Reem", text: "Is size M available?" },
            { id: "whatsapp" as const, name: "Khaled", text: "When will the order arrive?" },
            { id: "telegram" as const, name: "Omar", text: "I want to change my plan" },
          ].map(row => <li key={row.id} className="flex max-w-sm items-center gap-3 rounded-xl bg-sidebar-accent/70 px-3.5 py-2.5">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: CHANNELS[row.id].color }} />
            <span className="font-medium" style={{ color: "hsl(var(--sidebar-accent-foreground))" }}>{row.name}</span>
            <span className="truncate opacity-70">{row.text}</span>
          </li>)}
        </ul>
      </aside>
    </div>
  );
}
