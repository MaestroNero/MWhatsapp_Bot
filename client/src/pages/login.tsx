import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { Link, useLocation } from "wouter";
import { Loader2, Lock, User } from "lucide-react";

export default function LoginPage() {
  const { login } = useAuth();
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
      setError(err.message || "فشل تسجيل الدخول");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div dir="rtl" className="min-h-screen bg-[#07111f] text-white flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,rgba(20,184,166,0.15),transparent_50%)]" />

      <div className="w-full max-w-md relative">
        <div className="text-center mb-8">
          <Link href="/"><a className="text-3xl font-bold text-teal-300">NexusFlow</a></Link>
          <p className="text-slate-400 mt-2">تسجيل الدخول إلى مساحتك</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white/[0.03] backdrop-blur border border-white/10 rounded-2xl p-8 space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-medium">اسم المستخدم</label>
            <div className="relative">
              <User className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-black/30 border border-white/10 rounded-xl pr-11 pl-4 py-3 focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                required
                dir="ltr"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">كلمة المرور</label>
            <div className="relative">
              <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-black/30 border border-white/10 rounded-xl pr-11 pl-4 py-3 focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                required
                dir="ltr"
              />
            </div>
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl p-3 text-sm text-center">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-teal-500 hover:bg-teal-400 text-[#07111f] font-semibold rounded-xl py-3 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "تسجيل الدخول"}
          </button>

          <div className="flex justify-between text-xs text-slate-500">
            <Link href="/forgot-password"><a className="hover:text-teal-300">نسيت كلمة المرور؟</a></Link>
            <Link href="/register"><a className="hover:text-teal-300">إنشاء حساب</a></Link>
          </div>
        </form>
      </div>
    </div>
  );
}
