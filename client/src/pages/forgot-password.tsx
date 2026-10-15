import { useState } from "react";
import { Link } from "wouter";
import { saasApi } from "@/lib/saas-api";
import { Loader2 } from "lucide-react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [devToken, setDevToken] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMsg("");
    setDevToken("");
    try {
      const res = await saasApi.forgotPassword(email);
      setMsg(res.message);
      if (res.resetToken) setDevToken(res.resetToken);
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07111f] text-white flex items-center justify-center p-4" dir="rtl">
      <div className="w-full max-w-md space-y-4">
        <Link href="/login"><a className="text-teal-300 font-bold">← رجوع</a></Link>
        <h1 className="text-2xl font-bold">استعادة كلمة المرور</h1>
        <form onSubmit={submit} className="space-y-3 bg-white/[0.03] border border-white/10 rounded-2xl p-5">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="البريد الإلكتروني"
            className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm"
          />
          <button disabled={loading} className="w-full py-2.5 rounded-xl bg-teal-500 text-[#07111f] font-bold text-sm flex items-center justify-center gap-2">
            {loading && <Loader2 className="w-4 h-4 animate-spin" />} إرسال الرابط
          </button>
          {msg && <p className="text-sm text-slate-300">{msg}</p>}
          {devToken && (
            <p className="text-xs text-amber-300 break-all">
              Dev token: <Link href={`/reset-password?token=${devToken}`}><a className="underline">استخدم هنا</a></Link>
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
