/**
 * AI Agents — إدارة وكلاء الذكاء الاصطناعي
 * إعداد المزود + مفتاح API + جلب النماذج مباشرة + مصادقة Copilot
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { Layout } from "@/components/layout";
import { useToast } from "@/hooks/use-toast";
import {
  Bot, Key, Save, Trash2, Zap, CheckCircle, XCircle,
  Eye, EyeOff, RefreshCw, Globe, Cpu, TestTube, Loader2,
  ChevronDown, ChevronUp, Settings, Thermometer, Hash, MessageSquare,
  Copy, ExternalLink, Shield, Sparkles, ArrowRight,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

// =======================
// CSS Constants
// =======================
const INPUT = "w-full bg-gray-900/60 border border-gray-600/50 rounded-xl px-4 py-2.5 text-white text-sm placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all";
const LABEL = "block text-xs font-semibold text-gray-400 mb-1.5";
const BTN = "flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all disabled:opacity-50";

// =======================
// Providers
// =======================
interface ProviderDef {
  id: string;
  name: string;
  icon: string;
  color: string;
  bg: string;
  desc: string;
  baseUrl: string;
  defaultModels: string[];
  canFetchModels: boolean;
  apiKeyPlaceholder: string;
  authType: "key" | "copilot";
  helpUrl?: string;
}

const PROVIDERS: ProviderDef[] = [
  {
    id: "openai", name: "OpenAI", icon: "🤖",
    color: "text-green-400", bg: "from-green-500/10 to-green-600/5 border-green-500/20",
    desc: "GPT-4o, GPT-4, o3, o4-mini",
    baseUrl: "https://api.openai.com/v1",
    defaultModels: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-4", "gpt-3.5-turbo", "o3-mini"],
    canFetchModels: true, apiKeyPlaceholder: "sk-...", authType: "key",
    helpUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "anthropic", name: "Anthropic", icon: "🔮",
    color: "text-purple-400", bg: "from-purple-500/10 to-purple-600/5 border-purple-500/20",
    desc: "Claude Sonnet 4, Claude 3.7, Claude 3.5",
    baseUrl: "https://api.anthropic.com/v1",
    defaultModels: ["claude-sonnet-4-20250514", "claude-3-7-sonnet-20250219", "claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022", "claude-3-opus-20240229"],
    canFetchModels: true, apiKeyPlaceholder: "sk-ant-...", authType: "key",
    helpUrl: "https://console.anthropic.com/settings/keys",
  },
  {
    id: "copilot", name: "GitHub Copilot", icon: "🐙",
    color: "text-gray-300", bg: "from-gray-500/10 to-gray-600/5 border-gray-500/20",
    desc: "GPT-4o, Claude, o3 عبر Copilot",
    baseUrl: "https://api.githubcopilot.com",
    defaultModels: ["gpt-4o", "gpt-4o-mini", "claude-3.5-sonnet", "o3-mini", "o4-mini"],
    canFetchModels: false, apiKeyPlaceholder: "", authType: "copilot",
    helpUrl: "https://github.com/settings/copilot",
  },
  {
    id: "groq", name: "Groq", icon: "⚡",
    color: "text-orange-400", bg: "from-orange-500/10 to-orange-600/5 border-orange-500/20",
    desc: "LLaMA 3.3, Mixtral — سرعة فائقة",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModels: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "llama-3.1-70b-versatile", "mixtral-8x7b-32768", "gemma2-9b-it"],
    canFetchModels: true, apiKeyPlaceholder: "gsk_...", authType: "key",
    helpUrl: "https://console.groq.com/keys",
  },
  {
    id: "google", name: "Google Gemini", icon: "🌐",
    color: "text-blue-400", bg: "from-blue-500/10 to-blue-600/5 border-blue-500/20",
    desc: "Gemini 2.5 Pro/Flash",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModels: ["gemini-2.5-flash-preview-05-20", "gemini-2.5-pro-preview-05-06", "gemini-2.0-flash", "gemini-1.5-pro", "gemini-1.5-flash"],
    canFetchModels: true, apiKeyPlaceholder: "AIza...", authType: "key",
    helpUrl: "https://aistudio.google.com/apikey",
  },
  {
    id: "deepseek", name: "DeepSeek", icon: "🔵",
    color: "text-cyan-400", bg: "from-cyan-500/10 to-cyan-600/5 border-cyan-500/20",
    desc: "DeepSeek V3, R1 — أسعار منخفضة",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModels: ["deepseek-chat", "deepseek-reasoner"],
    canFetchModels: true, apiKeyPlaceholder: "sk-...", authType: "key",
    helpUrl: "https://platform.deepseek.com/api_keys",
  },
  {
    id: "openrouter", name: "OpenRouter", icon: "🚀",
    color: "text-pink-400", bg: "from-pink-500/10 to-pink-600/5 border-pink-500/20",
    desc: "مئات النماذج من مزود واحد",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModels: ["openai/gpt-4o", "anthropic/claude-3.5-sonnet", "google/gemini-pro-1.5", "meta-llama/llama-3.1-70b-instruct"],
    canFetchModels: true, apiKeyPlaceholder: "sk-or-v1-...", authType: "key",
    helpUrl: "https://openrouter.ai/keys",
  },
  {
    id: "xai", name: "xAI (Grok)", icon: "✖️",
    color: "text-white", bg: "from-gray-500/10 to-gray-600/5 border-gray-500/20",
    desc: "Grok-2, Grok-2 Mini",
    baseUrl: "https://api.x.ai/v1",
    defaultModels: ["grok-2-latest", "grok-2-mini", "grok-beta"],
    canFetchModels: true, apiKeyPlaceholder: "xai-...", authType: "key",
    helpUrl: "https://console.x.ai",
  },
  {
    id: "together", name: "Together AI", icon: "🤝",
    color: "text-indigo-400", bg: "from-indigo-500/10 to-indigo-600/5 border-indigo-500/20",
    desc: "نماذج مفتوحة المصدر",
    baseUrl: "https://api.together.xyz/v1",
    defaultModels: ["meta-llama/Llama-3.3-70B-Instruct-Turbo", "mistralai/Mixtral-8x22B-Instruct-v0.1", "Qwen/Qwen2.5-72B-Instruct-Turbo"],
    canFetchModels: true, apiKeyPlaceholder: "", authType: "key",
    helpUrl: "https://api.together.xyz/settings/api-keys",
  },
  {
    id: "custom", name: "Custom / Ollama", icon: "🔧",
    color: "text-gray-400", bg: "from-gray-500/10 to-gray-600/5 border-gray-500/20",
    desc: "Ollama, LM Studio, أي API متوافق",
    baseUrl: "http://localhost:11434/v1",
    defaultModels: [],
    canFetchModels: true, apiKeyPlaceholder: "ollama", authType: "key",
  },
];

// =======================
// Page
// =======================
export default function AIAgentsPage() {
  const { toast } = useToast();

  // State
  const [provider, setProvider] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [maxTokens, setMaxTokens] = useState(1024);
  const [temperature, setTemperature] = useState(0.7);
  const [systemPrompt, setSystemPrompt] = useState("أنت مساعد ذكي ومفيد. أجب على الأسئلة بوضوح وباللغة العربية.");
  const [fallback, setFallback] = useState("عذراً، لم أتمكن من معالجة طلبك حالياً.");
  const [isActive, setIsActive] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customModel, setCustomModel] = useState("");

  // Models
  const [models, setModels] = useState<{ id: string; name: string }[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);

  // Testing
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<"success" | "error" | null>(null);

  // Save
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Copilot
  const [copilotState, setCopilotState] = useState<"idle" | "pending" | "polling" | "ready">("idle");
  const [deviceCode, setDeviceCode] = useState<{ user_code: string; verification_uri: string; device_code: string; interval: number } | null>(null);
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  const prov = PROVIDERS.find(p => p.id === provider);

  // ---- Load existing config ----
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/settings/ai", { credentials: "include" });
        if (!res.ok) return;
        const data = await res.json();
        if (data) {
          setProvider(data.provider || null);
          setApiKey(data.apiKey || "");
          setBaseUrl(data.baseUrl || "");
          setModel(data.model || "");
          setMaxTokens(data.maxTokens || 1024);
          setTemperature(parseFloat(data.temperature) || 0.7);
          setSystemPrompt(data.systemPrompt || "");
          setFallback(data.fallbackResponse || "");
          setIsActive(!!data.isActive);
        }
      } catch {}
      setLoaded(true);
    })();
  }, []);

  // ---- Copilot cleanup ----
  useEffect(() => {
    return () => { if (pollRef.current) clearTimeout(pollRef.current); };
  }, []);

  // ---- Select provider ----
  const selectProvider = useCallback((id: string) => {
    const p = PROVIDERS.find(x => x.id === id)!;
    setProvider(id);
    setBaseUrl(p.baseUrl);
    if (!model || !p.defaultModels.includes(model)) {
      setModel(p.defaultModels[0] || "");
    }
    setModels(p.defaultModels.map(m => ({ id: m, name: m })));
    setTestResult(null);
    setCopilotState("idle");
    if (pollRef.current) { clearTimeout(pollRef.current); pollRef.current = null; }
  }, [model]);

  // ---- Fetch models from server ----
  const fetchModels = useCallback(async () => {
    if (!provider || !apiKey) return;
    setFetchingModels(true);
    try {
      const res = await fetch("/api/ai/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ provider, apiKey: apiKey.startsWith("•") ? undefined : apiKey, baseUrl }),
      });
      if (!res.ok) {
        const err = await res.json();
        toast({ title: err.message || "فشل جلب النماذج", variant: "destructive" });
        return;
      }
      const data = await res.json();
      if (data.models?.length) {
        setModels(data.models);
        toast({ title: `تم جلب ${data.models.length} نموذج` });
        // Auto-select first if current model not in list
        if (!data.models.find((m: any) => m.id === model)) {
          setModel(data.models[0].id);
        }
      } else {
        toast({ title: "لم يتم العثور على نماذج", variant: "destructive" });
      }
    } catch {
      toast({ title: "فشل جلب النماذج", variant: "destructive" });
    } finally {
      setFetchingModels(false);
    }
  }, [provider, apiKey, baseUrl, model, toast]);

  // ---- Test connection ----
  const testConnection = useCallback(async () => {
    if (!apiKey || apiKey.startsWith("•")) {
      toast({ title: "أدخل مفتاح API أولاً", variant: "destructive" });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ provider, apiKey, baseUrl, model }),
      });
      if (res.ok) {
        const data = await res.json();
        setTestResult("success");
        toast({ title: `✓ الاتصال ناجح — ${data.model || model}` });
      } else {
        const err = await res.json();
        setTestResult("error");
        toast({ title: err.message || "فشل الاتصال", variant: "destructive" });
      }
    } catch {
      setTestResult("error");
      toast({ title: "فشل اختبار الاتصال", variant: "destructive" });
    } finally {
      setTesting(false);
    }
  }, [provider, apiKey, baseUrl, model, toast]);

  // ---- Save config ----
  const saveConfig = useCallback(async () => {
    if (!provider) return;
    setSaving(true);
    try {
      const body: any = {
        provider,
        model,
        systemPrompt,
        temperature: String(temperature),
        maxTokens,
        isActive,
        fallbackResponse: fallback || "عذراً، لم أتمكن من معالجة طلبك حالياً.",
      };
      // Only send apiKey and baseUrl if not masked
      if (apiKey && !apiKey.startsWith("•")) body.apiKey = apiKey;
      if (baseUrl) body.baseUrl = baseUrl;

      const res = await fetch("/api/settings/ai", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const data = await res.json();
        setApiKey(data.apiKey || "");
        toast({ title: "تم حفظ الإعدادات بنجاح ✓" });
      } else {
        const err = await res.json();
        toast({ title: err.message || "فشل الحفظ", variant: "destructive" });
      }
    } catch {
      toast({ title: "حدث خطأ أثناء الحفظ", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }, [provider, apiKey, baseUrl, model, maxTokens, temperature, systemPrompt, fallback, isActive, toast]);

  // ---- Copilot Device Auth ----
  const startCopilotAuth = useCallback(async () => {
    setCopilotState("pending");
    try {
      const res = await fetch("/api/ai/copilot/device-code", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "فشل الاتصال بـ GitHub" }));
        toast({ title: err.message || "فشل بدء المصادقة", variant: "destructive" });
        setCopilotState("idle");
        return;
      }
      const data = await res.json();
      setDeviceCode(data);
      setCopilotState("polling");

      // Recursive polling with dynamic interval
      let currentInterval = (data.interval || 5) * 1000;
      const startTime = Date.now();
      const maxWaitMs = 15 * 60 * 1000; // 15 minutes

      const doPoll = async () => {
        // Timeout check
        if (Date.now() - startTime > maxWaitMs) {
          pollRef.current = null;
          setCopilotState("idle");
          toast({ title: "انتهت مهلة المصادقة — حاول مرة أخرى", variant: "destructive" });
          return;
        }

        try {
          const r = await fetch("/api/ai/copilot/poll-token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ device_code: data.device_code }),
          });

          if (!r.ok) {
            // Retry after interval
            pollRef.current = setTimeout(doPoll, currentInterval);
            return;
          }

          const d = await r.json().catch(() => null);
          if (!d) {
            pollRef.current = setTimeout(doPoll, currentInterval);
            return;
          }

          if (d.status === "ready" && (d.token || d.github_token)) {
            pollRef.current = null;
            setApiKey(d.github_token || d.token);
            setCopilotState("ready");
            toast({ title: "تم الاتصال بـ GitHub Copilot بنجاح! ✓" });
            return;
          }

          if (d.status === "slow_down") {
            // GitHub says slow down — add 5 seconds
            currentInterval += 5000;
            pollRef.current = setTimeout(doPoll, currentInterval);
            return;
          }

          if (d.status === "expired_token" || d.status === "access_denied" || d.status === "error") {
            pollRef.current = null;
            setCopilotState("idle");
            toast({ title: d.error_description || "فشلت المصادقة — حاول مرة أخرى", variant: "destructive" });
            return;
          }

          // authorization_pending → keep polling
          pollRef.current = setTimeout(doPoll, currentInterval);
        } catch {
          // Network error — retry
          pollRef.current = setTimeout(doPoll, currentInterval);
        }
      };

      // Start first poll after initial interval
      pollRef.current = setTimeout(doPoll, currentInterval);
    } catch {
      setCopilotState("idle");
      toast({ title: "فشل الاتصال", variant: "destructive" });
    }
  }, [toast]);

  // ---- Copy code ----
  const copyToClipboard = useCallback((text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      toast({ title: "تم النسخ" });
    });
  }, [toast]);

  if (!loaded) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[50vh]">
          <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-4 md:p-6 max-w-5xl mx-auto pb-20" dir="rtl">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-violet-500 to-blue-600 rounded-xl flex items-center justify-center">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">وكلاء الذكاء الاصطناعي</h1>
              <p className="text-xs text-gray-400">ربط AI للردود الذكية التلقائية</p>
            </div>
          </div>
          {isActive && provider && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-green-500/10 border border-green-500/30 rounded-xl text-sm">
              <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              <span className="text-green-400 font-medium">AI نشط</span>
            </div>
          )}
        </div>

        <div className="grid lg:grid-cols-12 gap-5">
          {/* ======== اختيار المزود ======== */}
          <div className="lg:col-span-4 xl:col-span-3 space-y-2">
            <h3 className="text-sm font-bold text-gray-400 mb-3">اختر المزود</h3>
            <div className="space-y-1.5">
              {PROVIDERS.map(p => {
                const active = provider === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => selectProvider(p.id)}
                    className={`w-full flex items-center gap-2.5 p-3 rounded-xl border transition-all text-right ${
                      active
                        ? `bg-gradient-to-r ${p.bg} border-opacity-60 shadow-lg`
                        : "bg-gray-800/40 border-gray-700/40 hover:bg-gray-800/70"
                    }`}
                  >
                    <span className="text-xl flex-shrink-0">{p.icon}</span>
                    <div className="flex-1 min-w-0">
                      <div className={`text-sm font-semibold ${active ? p.color : "text-white"}`}>{p.name}</div>
                      <div className="text-[10px] text-gray-500 truncate">{p.desc}</div>
                    </div>
                    {active && apiKey && <CheckCircle className="w-4 h-4 text-green-400 flex-shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ======== إعدادات المزود ======== */}
          <div className="lg:col-span-8 xl:col-span-9">
            {!prov ? (
              <div className="flex flex-col items-center justify-center py-20 text-gray-500">
                <Sparkles className="w-14 h-14 mb-3 opacity-20" />
                <p className="text-base font-medium">اختر مزود AI من القائمة</p>
                <p className="text-xs mt-1">أدخل مفتاح API وابدأ باستخدام الردود الذكية</p>
              </div>
            ) : (
              <div className="space-y-4">

                {/* رأس المزود */}
                <div className="bg-gray-800/50 rounded-2xl border border-gray-700/50 p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-3xl">{prov.icon}</span>
                      <div>
                        <h3 className="text-lg font-bold text-white">{prov.name}</h3>
                        <p className="text-xs text-gray-400">{prov.desc}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {prov.helpUrl && (
                        <a href={prov.helpUrl} target="_blank" rel="noreferrer" className="p-2 text-gray-500 hover:text-blue-400 transition-colors" title="احصل على مفتاح API">
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <label className="flex items-center gap-2 bg-gray-700/40 rounded-xl px-3 py-1.5 cursor-pointer">
                        <span className="text-xs text-gray-400">{isActive ? "مفعل" : "معطل"}</span>
                        <div className={`w-9 h-5 rounded-full transition-colors flex items-center p-0.5 ${isActive ? "bg-green-500" : "bg-gray-600"}`}
                          onClick={() => setIsActive(!isActive)}>
                          <div className={`w-4 h-4 bg-white rounded-full transition-transform ${isActive ? "translate-x-0" : "translate-x-4"}`} />
                        </div>
                      </label>
                    </div>
                  </div>
                </div>

                {/* مفتاح API / مصادقة Copilot */}
                <div className="bg-gray-800/50 rounded-2xl border border-gray-700/50 p-4 space-y-3">
                  {prov.authType === "copilot" ? (
                    <CopilotAuth
                      state={copilotState}
                      deviceCode={deviceCode}
                      apiKey={apiKey}
                      onStart={startCopilotAuth}
                      onCopy={copyToClipboard}
                      onDisconnect={() => { setApiKey(""); setCopilotState("idle"); }}
                    />
                  ) : (
                    <>
                      <div>
                        <label className={LABEL}>
                          <Key className="w-3.5 h-3.5 inline ml-1" /> مفتاح API
                          {prov.helpUrl && (
                            <a href={prov.helpUrl} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline mr-2 font-normal">
                              احصل على المفتاح ←
                            </a>
                          )}
                        </label>
                        <div className="relative">
                          <input
                            type={showKey ? "text" : "password"}
                            value={apiKey}
                            onChange={e => setApiKey(e.target.value)}
                            placeholder={prov.apiKeyPlaceholder}
                            className={`${INPUT} pl-10`}
                            dir="ltr"
                          />
                          <button onClick={() => setShowKey(!showKey)} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white">
                            {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {/* عنوان API المخصص */}
                      {prov.id === "custom" && (
                        <div>
                          <label className={LABEL}><Globe className="w-3.5 h-3.5 inline ml-1" /> عنوان API</label>
                          <input value={baseUrl} onChange={e => setBaseUrl(e.target.value)} className={INPUT} placeholder="http://localhost:11434/v1" dir="ltr" />
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* اختيار النموذج */}
                <div className="bg-gray-800/50 rounded-2xl border border-gray-700/50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className={`${LABEL} mb-0`}><Cpu className="w-3.5 h-3.5 inline ml-1" /> النموذج</label>
                    {prov.canFetchModels && apiKey && !apiKey.startsWith("•") && (
                      <button
                        onClick={fetchModels}
                        disabled={fetchingModels}
                        className="flex items-center gap-1 px-2.5 py-1 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 rounded-lg text-[11px] font-medium transition-colors disabled:opacity-50"
                      >
                        {fetchingModels ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                        جلب النماذج
                      </button>
                    )}
                  </div>

                  {models.length > 0 ? (
                    <select value={model} onChange={e => setModel(e.target.value)} className={INPUT}>
                      {models.map(m => (
                        <option key={m.id} value={m.id}>{m.name || m.id}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={customModel || model}
                      onChange={e => { setCustomModel(e.target.value); setModel(e.target.value); }}
                      className={INPUT}
                      placeholder="اسم النموذج — مثال: llama2, mistral"
                      dir="ltr"
                    />
                  )}

                  {model && (
                    <p className="text-[10px] text-gray-500">النموذج المحدد: <span className="text-gray-300 font-mono">{model}</span></p>
                  )}
                </div>

                {/* تعليمات النظام */}
                <div className="bg-gray-800/50 rounded-2xl border border-gray-700/50 p-4">
                  <label className={LABEL}><MessageSquare className="w-3.5 h-3.5 inline ml-1" /> تعليمات النظام (System Prompt)</label>
                  <textarea
                    value={systemPrompt}
                    onChange={e => setSystemPrompt(e.target.value)}
                    rows={3}
                    className={`${INPUT} resize-none`}
                    placeholder="أنت مساعد ذكي ومفيد..."
                  />
                  <p className="text-[10px] text-gray-500 mt-1">يحدد شخصية وسلوك الـ AI عند الرد على الرسائل</p>
                </div>

                {/* إعدادات متقدمة */}
                <div className="bg-gray-800/50 rounded-2xl border border-gray-700/50">
                  <button
                    onClick={() => setShowAdvanced(!showAdvanced)}
                    className="w-full flex items-center justify-between p-4 text-sm text-gray-400 hover:text-white transition-colors"
                  >
                    <span className="flex items-center gap-2"><Settings className="w-4 h-4" /> إعدادات متقدمة</span>
                    {showAdvanced ? <ChavronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  <AnimatePresence>
                    {showAdvanced && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="px-4 pb-4 space-y-3 border-t border-gray-700/30 pt-3">
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className={LABEL}><Hash className="w-3 h-3 inline ml-1" /> Max Tokens</label>
                              <input type="number" value={maxTokens} onChange={e => setMaxTokens(Number(e.target.value))} className={INPUT} min={50} max={16384} />
                            </div>
                            <div>
                              <label className={LABEL}><Thermometer className="w-3 h-3 inline ml-1" /> Temperature</label>
                              <input type="number" step="0.1" min="0" max="2" value={temperature} onChange={e => setTemperature(Number(e.target.value))} className={INPUT} />
                            </div>
                          </div>
                          <div>
                            <label className={LABEL}><Shield className="w-3 h-3 inline ml-1" /> رد احتياطي (عند الفشل)</label>
                            <input value={fallback} onChange={e => setFallback(e.target.value)} className={INPUT} placeholder="عذراً، لم أتمكن من المعالجة" />
                          </div>
                          {prov.id !== "custom" && (
                            <div>
                              <label className={LABEL}><Globe className="w-3 h-3 inline ml-1" /> عنوان API (اختياري)</label>
                              <input value={baseUrl} onChange={e => setBaseUrl(e.target.value)} className={INPUT} placeholder={prov.baseUrl} dir="ltr" />
                              <p className="text-[10px] text-gray-500 mt-1">اتركه فارغاً لاستخدام الافتراضي</p>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* أزرار الإجراءات */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={testConnection}
                    disabled={testing || !apiKey || apiKey.startsWith("•")}
                    className={`${BTN} px-5 ${
                      testResult === "success" ? "bg-green-600 text-white" :
                      testResult === "error" ? "bg-red-600 text-white" :
                      "bg-gray-700/60 hover:bg-gray-600 text-white"
                    }`}
                  >
                    {testing ? <Loader2 className="w-4 h-4 animate-spin" /> :
                     testResult === "success" ? <CheckCircle className="w-4 h-4" /> :
                     testResult === "error" ? <XCircle className="w-4 h-4" /> :
                     <TestTube className="w-4 h-4" />}
                    اختبار
                  </button>
                  <button
                    onClick={saveConfig}
                    disabled={saving || !apiKey || !model}
                    className={`flex-1 ${BTN} bg-blue-600 hover:bg-blue-700 text-white`}
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    حفظ الإعدادات
                  </button>
                </div>

              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}

// Workaround for typo autocomplete
const ChavronUp = ChevronUp;

// =======================
// Copilot Auth Component
// =======================
function CopilotAuth({ state, deviceCode, apiKey, onStart, onCopy, onDisconnect }: {
  state: "idle" | "pending" | "polling" | "ready";
  deviceCode: { user_code: string; verification_uri: string; device_code: string; interval: number } | null;
  apiKey: string;
  onStart: () => void;
  onCopy: (text: string) => void;
  onDisconnect: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="p-4 bg-gradient-to-br from-[#161b22]/80 to-[#0d1117]/80 border border-[#30363d] rounded-xl">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center">
            <svg className="w-6 h-6 text-white" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>
            </svg>
          </div>
          <div>
            <h4 className="font-semibold text-white">مصادقة GitHub Copilot</h4>
            <p className="text-xs text-gray-400">اتصال مباشر عبر Device Flow</p>
          </div>
        </div>

        {/* حالة: متصل */}
        {(state === "ready" || (state === "idle" && apiKey && apiKey.length > 10)) && (
          <div className="flex items-center justify-between p-3 bg-green-500/10 border border-green-500/30 rounded-lg">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-400" />
              <span className="text-sm text-green-400 font-medium">متصل بـ GitHub Copilot</span>
            </div>
            <button onClick={onDisconnect} className="text-xs text-red-400 hover:underline">قطع الاتصال</button>
          </div>
        )}

        {/* حالة: بانتظار المصادقة */}
        {state === "polling" && deviceCode && (
          <div className="space-y-3">
            <div className="text-center">
              <p className="text-sm text-gray-300 mb-2">افتح الرابط التالي وأدخل الرمز:</p>
              <a
                href={deviceCode.verification_uri}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-blue-400 hover:underline text-sm"
              >
                {deviceCode.verification_uri} <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex items-center justify-center gap-3 p-3 bg-gray-800/80 rounded-lg">
              <span className="text-2xl font-mono font-bold text-white tracking-wider">{deviceCode.user_code}</span>
              <button onClick={() => onCopy(deviceCode.user_code)} className="p-1.5 text-gray-400 hover:text-white bg-gray-700 rounded-lg">
                <Copy className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-2 text-amber-400 text-xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>بانتظار المصادقة...</span>
            </div>
          </div>
        )}

        {/* حالة: غير متصل */}
        {state === "idle" && (!apiKey || apiKey.length <= 10) && (
          <button
            onClick={onStart}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#238636] hover:bg-[#2ea043] text-white rounded-lg font-medium transition-colors"
          >
            <svg className="w-5 h-5" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>
            </svg>
            تسجيل الدخول عبر GitHub
          </button>
        )}

        {/* حالة: جاري البدء */}
        {state === "pending" && (
          <div className="flex items-center justify-center gap-2 py-3 text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm">جاري البدء...</span>
          </div>
        )}
      </div>
      <p className="text-[10px] text-gray-500 text-center">يتطلب اشتراك GitHub Copilot نشط</p>
    </div>
  );
}
