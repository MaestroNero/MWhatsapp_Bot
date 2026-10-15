// AI provider access shared by the webhook, the WhatsApp handler and the settings routes.
import OpenAI from "openai";
import { storage } from "./storage";

export const PROVIDER_URLS: Record<string, string> = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  groq: "https://api.groq.com/openai/v1",
  google: "https://generativelanguage.googleapis.com/v1beta/openai",
  copilot: "https://api.githubcopilot.com",
  deepseek: "https://api.deepseek.com/v1",
  openrouter: "https://openrouter.ai/api/v1",
  xai: "https://api.x.ai/v1",
  together: "https://api.together.xyz/v1",
  custom: "http://localhost:11434/v1",
};

export function resolveBaseUrl(provider?: string | null, baseUrl?: string | null): string {
  return baseUrl || (provider && PROVIDER_URLS[provider]) || PROVIDER_URLS.openai;
}

const envClient = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || "dummy",
  baseURL: process.env.OPENAI_BASE_URL,
});

// Reused while the stored provider settings stay the same.
let cached: { key: string; client: OpenAI } | null = null;

/** Client for the stored AI config, falling back to OPENAI_* env vars. */
export async function getAiClient(): Promise<OpenAI> {
  try {
    const cfg = await storage.getAiConfig();
    if (cfg.apiKey) {
      const baseURL = resolveBaseUrl(cfg.provider, cfg.baseUrl);
      const key = `${baseURL}|${cfg.apiKey}`;
      if (cached?.key !== key) cached = { key, client: new OpenAI({ apiKey: cfg.apiKey, baseURL }) };
      return cached.client;
    }
  } catch (e) {
    console.error("[AI] Failed to load AI config:", (e as Error).message);
  }
  return envClient;
}

export interface AiReplyRequest {
  content: string;
  /** Group whose customPrompt overrides the global system prompt. */
  groupId?: string | null;
}

export type AiReply =
  | { status: "ok"; text: string }
  | { status: "disabled"; text: string }
  | { status: "error"; text: string; error: Error };

/** Generate a reply with the configured model; returns the fallback text when disabled or failing. */
export async function generateAiReply({ content, groupId }: AiReplyRequest): Promise<AiReply> {
  const cfg = await storage.getAiConfig();
  if (!cfg.isActive) return { status: "disabled", text: cfg.fallbackResponse };
  try {
    let systemPrompt = cfg.systemPrompt;
    if (groupId) {
      const group = await storage.getGroupByGroupId(groupId);
      if (group?.customPrompt) systemPrompt = group.customPrompt;
    }
    const client = await getAiClient();
    const completion = await client.chat.completions.create({
      model: cfg.model,
      temperature: parseFloat(cfg.temperature),
      max_tokens: cfg.maxTokens,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content },
      ],
    });
    return { status: "ok", text: completion.choices[0]?.message?.content || cfg.fallbackResponse };
  } catch (e) {
    return { status: "error", text: cfg.fallbackResponse, error: e as Error };
  }
}
