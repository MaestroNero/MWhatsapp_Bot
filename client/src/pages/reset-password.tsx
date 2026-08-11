import { useState } from "react";
import { Link, useLocation } from "wouter";
import { saasApi } from "@/lib/saas-api";
import { Loader2 } from "lucide-react";

export default function ResetPasswordPage() {
  const token = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "").get("token") || "";
  const [, setLoc] = useLocation();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await saasApi.resetPassword(token, password);
      setLoc("/login");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07111f] text-white flex items-center justify-center p-4" dir="rtl">
      <form onSubmit={submit} className="w-full max-w-md space-y-3 bg-white/[0.03] border border-white/10 rounded-2xl p-5">
        <h1 className="text-xl font-bold">كلمة مرور جديدة</h1>
        <input
          type="password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="كلمة المرور الجديدة"
          className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm"
        />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button disabled={loading || !token} className="w-full py-2.5 rounded-xl bg-teal-500 text-[#07111f] font-bold text-sm flex items-center justify-center gap-2">
          {loading && <Loader2 className="w-4 h-4 animate-spin" />} حفظ
        </button>
        <Link href="/login"><a className="text-sm text-slate-400 block text-center">تسجيل الدخول</a></Link>
      </form>
    </div>
  );
}
