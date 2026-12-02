import { useState } from "react";
import { Link, useLocation } from "wouter";
import { saasApi } from "@/lib/saas-api";
import { useAuth } from "@/lib/auth";
import { Loader2 } from "lucide-react";

export default function RegisterPage() {
  const [, setLoc] = useLocation();
  const { refresh } = useAuth() as any;
  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    displayName: "",
    tenantName: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await saasApi.register(form);
      if (typeof refresh === "function") await refresh();
      else window.location.href = "/dashboard";
      setLoc("/dashboard");
    } catch (err: any) {
      setError(err.message || "فشل التسجيل");
    } finally {
      setLoading(false);
    }
  };

  const field = (key: keyof typeof form, label: string, type = "text", placeholder = "") => (
    <div>
      <label className="block text-xs text-slate-400 mb-1">{label}</label>
      <input
        type={type}
        required={key !== "tenantName"}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        placeholder={placeholder}
        className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-[#07111f] text-white flex items-center justify-center p-4" dir="rtl">
      <div className="w-full max-w-md">
        <Link href="/"><a className="text-teal-300 font-bold text-xl">NexusFlow</a></Link>
        <h1 className="text-2xl font-bold mt-6 mb-2">إنشاء حساب</h1>
        <p className="text-sm text-slate-400 mb-6">مساحة خاصة بك + خطة مجانية للبدء</p>
        <form onSubmit={submit} className="space-y-3 bg-white/[0.03] border border-white/10 rounded-2xl p-5">
          {field("displayName", "الاسم الظاهر", "text", "محمد...")}
          {field("username", "اسم المستخدم", "text", "yourname")}
          {field("email", "البريد الإلكتروني", "email", "you@example.com")}
          {field("password", "كلمة المرور (8+)", "password")}
          {field("tenantName", "اسم المساحة (اختياري)", "text", "متجري")}
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button disabled={loading} className="w-full py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-[#07111f] font-bold text-sm disabled:opacity-50 flex items-center justify-center gap-2">
            {loading && <Loader2 className="w-4 h-4 animate-spin" />} إنشاء الحساب
          </button>
        </form>
        <p className="text-sm text-slate-500 mt-4 text-center">
          لديك حساب؟ <Link href="/login"><a className="text-teal-300">تسجيل الدخول</a></Link>
        </p>
      </div>
    </div>
  );
}
