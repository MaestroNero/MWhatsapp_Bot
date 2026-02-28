/**
 * AI Agents Management Page
 * إدارة وكلاء الذكاء الاصطناعي وربط الـ APIs
 */

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useToast } from "@/hooks/use-toast";
import { 
  Bot, Key, Save, Plus, Trash2, Settings, Zap, 
  CheckCircle, XCircle, Eye, EyeOff, RefreshCw,
  Globe, Server, Cpu, Shield, TestTube, Loader2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface AIProvider {
  id: string;
  name: string;
  displayName: string;
  icon: string;
  description: string;
  models: string[];
  baseUrl: string;
  isConfigured: boolean;
}

interface AIConfig {
  provider: string;
  apiKey: string;
  baseUrl: string;
  model: string;
  maxTokens: number;
  temperature: number;
  systemPrompt: string;
  isActive: boolean;
}

const defaultProviders: AIProvider[] = [
  {
    id: "openai",
    name: "openai",
    displayName: "OpenAI",
    icon: "🤖",
    description: "GPT-4, GPT-4o, GPT-3.5 Turbo",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-4", "gpt-3.5-turbo"],
    baseUrl: "https://api.openai.com/v1",
    isConfigured: false,
  },
  {
    id: "anthropic",
    name: "anthropic",
    displayName: "Anthropic",
    icon: "🔮",
    description: "Claude 3.5, Claude 3 Opus/Sonnet",
    models: ["claude-3-5-sonnet-20241022", "claude-3-opus-20240229", "claude-3-sonnet-20240229", "claude-3-haiku-20240307"],
    baseUrl: "https://api.anthropic.com/v1",
    isConfigured: false,
  },
  {
    id: "copilot",
    name: "copilot",
    displayName: "GitHub Copilot",
    icon: "🐙",
    description: "GitHub Copilot API - مصادقة عبر GitHub",
    models: ["gpt-4o", "gpt-4o-mini", "claude-3.5-sonnet", "o3-mini"],
    baseUrl: "https://api.githubcopilot.com",
    isConfigured: false,
  },
  {
    id: "groq",
    name: "groq",
    displayName: "Groq",
    icon: "⚡",
    description: "LLaMA 3, Mixtral - سريع جداً",
    models: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768"],
    baseUrl: "https://api.groq.com/openai/v1",
    isConfigured: false,
  },
  {
    id: "google",
    name: "google",
    displayName: "Google AI",
    icon: "🌐",
    description: "Gemini Pro, Gemini Flash",
    models: ["gemini-1.5-pro", "gemini-1.5-flash", "gemini-pro"],
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    isConfigured: false,
  },
  {
    id: "custom",
    name: "custom",
    displayName: "Custom / Self-Hosted",
    icon: "🔧",
    description: "Ollama, LM Studio, أو أي API متوافق",
    models: [],
    baseUrl: "http://localhost:11434/v1",
    isConfigured: false,
  },
];

export default function AIAgentsPage() {
  const { toast } = useToast();
  const [providers, setProviders] = useState<AIProvider[]>(defaultProviders);
  const [selectedProvider, setSelectedProvider] = useState<AIProvider | null>(null);
  const [config, setConfig] = useState<AIConfig>({
    provider: "",
    apiKey: "",
    baseUrl: "",
    model: "",
    maxTokens: 1024,
    temperature: 0.7,
    systemPrompt: "أنت مساعد ذكي ومفيد. أجب على الأسئلة بوضوح وباللغة العربية.",
    isActive: false,
  });
  const [showApiKey, setShowApiKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<"success" | "error" | null>(null);
  const [saving, setSaving] = useState(false);
  const [customModel, setCustomModel] = useState("");

  // Load saved configuration
  useEffect(() => {
    fetchConfig();
  }, []);

  async function fetchConfig() {
    try {
      const res = await fetch("/api/settings/ai-config", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        if (data) {
          setConfig(data);
          // Mark provider as configured
          const provider = providers.find(p => p.name === data.provider);
          if (provider) {
            setSelectedProvider(provider);
            setProviders(prev => prev.map(p => 
              p.name === data.provider ? { ...p, isConfigured: true } : p
            ));
          }
        }
      }
    } catch (error) {
      console.error("Failed to fetch AI config:", error);
    }
  }

  async function saveConfig() {
    setSaving(true);
    try {
      const res = await fetch("/api/settings/ai-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(config),
      });

      if (res.ok) {
        toast({ title: "تم حفظ الإعدادات بنجاح" });
        setProviders(prev => prev.map(p => 
          p.name === config.provider ? { ...p, isConfigured: true } : p
        ));
      } else {
        const error = await res.json();
        toast({ title: error.message || "فشل حفظ الإعدادات", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "حدث خطأ أثناء الحفظ", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  async function testConnection() {
    if (!config.apiKey || !config.baseUrl) {
      toast({ title: "أدخل مفتاح API والعنوان أولاً", variant: "destructive" });
      return;
    }

    setTesting(true);
    setTestResult(null);

    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          provider: config.provider,
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
          model: config.model,
        }),
      });

      if (res.ok) {
        setTestResult("success");
        toast({ title: "الاتصال ناجح! ✓" });
      } else {
        setTestResult("error");
        const error = await res.json();
        toast({ title: error.message || "فشل الاتصال", variant: "destructive" });
      }
    } catch (error) {
      setTestResult("error");
      toast({ title: "فشل اختبار الاتصال", variant: "destructive" });
    } finally {
      setTesting(false);
    }
  }

  function selectProvider(provider: AIProvider) {
    setSelectedProvider(provider);
    setConfig(prev => ({
      ...prev,
      provider: provider.name,
      baseUrl: provider.baseUrl,
      model: provider.models[0] || "",
    }));
    setTestResult(null);
  }

  return (
    <Layout>
      <div className="space-y-4 md:space-y-6 pb-20 md:pb-6">
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2">
              <Bot className="w-5 h-5 md:w-6 md:h-6" /> وكلاء الذكاء الاصطناعي
            </h1>
            <p className="text-sm text-muted-foreground">إعداد AI للردود التلقائية</p>
          </div>
          {config.isActive && config.provider && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-green-500/10 border border-green-500/30 rounded-lg">
              <CheckCircle className="w-4 h-4 text-green-400" />
              <span className="text-sm text-green-400">AI نشط</span>
            </div>
          )}
        </header>

        <div className="grid lg:grid-cols-3 gap-4">
          {/* Providers List - Compact */}
          <div className="space-y-2">
            <h3 className="text-sm font-medium text-muted-foreground mb-3">اختر المزود</h3>
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
              {providers.map((provider) => (
                <motion.button
                  key={provider.id}
                  onClick={() => selectProvider(provider)}
                  className={`w-full p-3 rounded-lg text-right transition-all ${
                    selectedProvider?.id === provider.id
                      ? "bg-primary/10 border-2 border-primary"
                      : "bg-card/50 hover:bg-card border border-white/10"
                  }`}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{provider.icon}</span>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">{provider.displayName}</div>
                    </div>
                    {provider.isConfigured && (
                      <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
                    )}
                  </div>
                </motion.button>
              ))}
            </div>
          </div>

          {/* Configuration Panel */}
          <div className="lg:col-span-2">
            {selectedProvider ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-card/50 border border-white/10 rounded-xl p-4 md:p-6 space-y-4"
              >
                {/* Header */}
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">{selectedProvider.icon}</span>
                    <h3 className="text-lg font-semibold">{selectedProvider.displayName}</h3>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer bg-white/5 px-3 py-1.5 rounded-lg">
                    <span className="text-sm">{config.isActive ? "مفعل" : "معطل"}</span>
                    <input
                      type="checkbox"
                      checked={config.isActive}
                      onChange={(e) => setConfig({ ...config, isActive: e.target.checked })}
                      className="w-4 h-4 rounded"
                    />
                  </label>
                </div>

                {/* API Key - Different UI for Copilot */}
                {selectedProvider.name === "copilot" ? (
                  <div className="space-y-3">
                    <div className="p-4 bg-gradient-to-br from-[#161b22]/80 to-[#0d1117]/80 border border-[#30363d] rounded-xl">
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center">
                          <svg className="w-6 h-6" viewBox="0 0 16 16" fill="currentColor">
                            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>
                          </svg>
                        </div>
                        <div>
                          <h4 className="font-medium">مصادقة GitHub Copilot</h4>
                          <p className="text-xs text-muted-foreground">اتصل بحساب GitHub للوصول إلى Copilot</p>
                        </div>
                      </div>
                      
                      {config.apiKey ? (
                        <div className="flex items-center justify-between p-3 bg-green-500/10 border border-green-500/30 rounded-lg">
                          <div className="flex items-center gap-2">
                            <CheckCircle className="w-4 h-4 text-green-500" />
                            <span className="text-sm text-green-400">تم الاتصال بنجاح</span>
                          </div>
                          <button
                            onClick={() => setConfig({ ...config, apiKey: "" })}
                            className="text-xs text-red-400 hover:underline"
                          >
                            قطع الاتصال
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            // GitHub OAuth flow
                            const clientId = import.meta.env.VITE_GITHUB_CLIENT_ID || "";
                            if (!clientId) {
                              toast({ 
                                title: "خطأ في الإعدادات", 
                                description: "يرجى إعداد GITHUB_CLIENT_ID في ملف .env",
                                variant: "destructive" 
                              });
                              return;
                            }
                            const redirectUri = `${window.location.origin}/api/auth/github/callback`;
                            const scope = "copilot";
                            const authUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scope}`;
                            window.location.href = authUrl;
                          }}
                          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-[#238636] hover:bg-[#2ea043] text-white rounded-lg font-medium transition-colors"
                        >
                          <svg className="w-5 h-5" viewBox="0 0 16 16" fill="currentColor">
                            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>
                          </svg>
                          تسجيل الدخول عبر GitHub
                        </button>
                      )}
                    </div>
                    
                    <p className="text-xs text-muted-foreground text-center">
                      يتطلب اشتراك GitHub Copilot نشط
                    </p>
                  </div>
                ) : (
                  <div>
                    <label className="text-sm font-medium flex items-center gap-2 mb-1.5">
                      <Key className="w-4 h-4" /> مفتاح API
                    </label>
                    <div className="relative">
                      <input
                        type={showApiKey ? "text" : "password"}
                        value={config.apiKey}
                        onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
                        placeholder="sk-..."
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2.5 pr-10 text-sm"
                        dir="ltr"
                      />
                      <button
                        onClick={() => setShowApiKey(!showApiKey)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 p-1 hover:bg-white/10 rounded"
                      >
                        {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {/* Base URL - Collapsible for standard providers */}
                {selectedProvider.name === "custom" && (
                  <div>
                    <label className="text-sm font-medium flex items-center gap-2 mb-1.5">
                      <Globe className="w-4 h-4" /> عنوان API
                    </label>
                    <input
                      type="text"
                      value={config.baseUrl}
                      onChange={(e) => setConfig({ ...config, baseUrl: e.target.value })}
                      placeholder="http://localhost:11434/v1"
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2.5 text-sm"
                      dir="ltr"
                    />
                  </div>
                )}

                {/* Model Selection */}
                <div>
                  <label className="text-sm font-medium flex items-center gap-2 mb-1.5">
                    <Cpu className="w-4 h-4" /> النموذج
                  </label>
                  {selectedProvider.models.length > 0 ? (
                    <select
                      value={config.model}
                      onChange={(e) => setConfig({ ...config, model: e.target.value })}
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2.5 text-sm"
                    >
                      {selectedProvider.models.map((model) => (
                        <option key={model} value={model}>{model}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={customModel}
                      onChange={(e) => {
                        setCustomModel(e.target.value);
                        setConfig({ ...config, model: e.target.value });
                      }}
                      placeholder="llama2, mistral, etc."
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2.5 text-sm"
                    />
                  )}
                </div>

                {/* Settings in a row */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">Max Tokens</label>
                    <input
                      type="number"
                      value={config.maxTokens}
                      onChange={(e) => setConfig({ ...config, maxTokens: Number(e.target.value) })}
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">Temperature</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="1"
                      value={config.temperature}
                      onChange={(e) => setConfig({ ...config, temperature: Number(e.target.value) })}
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {/* System Prompt */}
                <div>
                  <label className="text-sm font-medium mb-1.5 block">تعليمات النظام (System Prompt)</label>
                  <textarea
                    value={config.systemPrompt}
                    onChange={(e) => setConfig({ ...config, systemPrompt: e.target.value })}
                    rows={3}
                    className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm resize-none"
                    placeholder="أنت مساعد ذكي..."
                  />
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-3 border-t border-white/10">
                  <button
                    onClick={testConnection}
                    disabled={testing || !config.apiKey}
                    className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-lg text-sm disabled:opacity-50"
                  >
                    {testing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : testResult === "success" ? (
                      <CheckCircle className="w-4 h-4 text-green-500" />
                    ) : testResult === "error" ? (
                      <XCircle className="w-4 h-4 text-red-500" />
                    ) : (
                      <TestTube className="w-4 h-4" />
                    )}
                    اختبار
                  </button>
                  <button
                    onClick={saveConfig}
                    disabled={saving || !config.apiKey || !config.model}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    حفظ الإعدادات
                  </button>
                </div>
              </motion.div>
            ) : (
              <div className="bg-card/50 border border-white/10 rounded-xl p-8 text-center">
                <Bot className="w-12 h-12 mx-auto text-muted-foreground/30 mb-3" />
                <p className="text-muted-foreground text-sm">اختر مزود AI من القائمة</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
