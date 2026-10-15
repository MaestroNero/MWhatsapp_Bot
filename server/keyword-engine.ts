import { storage } from "./storage";
import type { KeywordRule } from "@shared/schema";

/**
 * Keyword Matching Engine
 * Matches incoming messages against keyword rules and returns the appropriate response
 */

export interface MatchResult {
  matched: boolean;
  rule?: KeywordRule;
  response?: string;
  action?: string;
  replyDelay?: number;
}

// Cooldown tracker: Map<"ruleId:senderPhone" → lastTriggeredTimestamp>
const cooldownMap = new Map<string, number>();

// Clean cooldown map periodically (every 10 minutes)
setInterval(() => {
  const now = Date.now();
  cooldownMap.forEach((ts, key) => {
    if (now - ts > 86400 * 1000) cooldownMap.delete(key);
  });
}, 10 * 60 * 1000).unref();

/**
 * Check if a rule is within its scheduled time window
 */
function isWithinSchedule(rule: KeywordRule): boolean {
  if (!rule.scheduleStart && !rule.scheduleEnd) return true;

  const now = new Date();
  // Use Asia/Riyadh timezone
  const timeStr = now.toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", timeZone: "Asia/Riyadh" });
  const [hh, mm] = timeStr.split(":").map(Number);
  const currentMinutes = hh * 60 + mm;

  // Check day of week
  if (rule.scheduleDays) {
    const dayOfWeek = new Date().toLocaleDateString("en-US", { weekday: "long", timeZone: "Asia/Riyadh" });
    const dayMap: Record<string, number> = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
    const currentDay = dayMap[dayOfWeek] ?? 0;
    const allowedDays = rule.scheduleDays.split(",").map(d => parseInt(d.trim()));
    if (!allowedDays.includes(currentDay)) return false;
  }

  if (rule.scheduleStart && rule.scheduleEnd) {
    const [sh, sm] = rule.scheduleStart.split(":").map(Number);
    const [eh, em] = rule.scheduleEnd.split(":").map(Number);
    const startMin = sh * 60 + sm;
    const endMin = eh * 60 + em;

    if (startMin <= endMin) {
      // Same day range (e.g., 09:00 - 17:00)
      return currentMinutes >= startMin && currentMinutes <= endMin;
    } else {
      // Overnight range (e.g., 22:00 - 06:00)
      return currentMinutes >= startMin || currentMinutes <= endMin;
    }
  }

  return true;
}

/**
 * Check cooldown for a rule + sender combination
 */
function checkCooldown(ruleId: number, senderPhone: string, cooldownSeconds: number): boolean {
  if (cooldownSeconds <= 0) return true;
  const key = `${ruleId}:${senderPhone}`;
  const lastTriggered = cooldownMap.get(key);
  if (!lastTriggered) return true;
  return (Date.now() - lastTriggered) >= cooldownSeconds * 1000;
}

function setCooldown(ruleId: number, senderPhone: string): void {
  cooldownMap.set(`${ruleId}:${senderPhone}`, Date.now());
}

/**
 * Pick a random response from ||| separated text
 */
function pickRandomResponse(text: string, useRandom: boolean): string {
  if (!useRandom || !text.includes("|||")) return text;
  const parts = text.split("|||").map(s => s.trim()).filter(Boolean);
  if (parts.length === 0) return text;
  return parts[Math.floor(Math.random() * parts.length)];
}

/**
 * Check if a message matches a given rule based on match type
 */
function matchesRule(content: string, rule: KeywordRule): boolean {
  const text = rule.caseSensitive ? content : content.toLowerCase();

  switch (rule.matchType) {
    case "exact":
      // For exact match, check if any value matches exactly (comma-separated)
      const exactValues = rule.matchValue.split(",").map(v => v.trim());
      return exactValues.some(value => {
        const val = rule.caseSensitive ? value : value.toLowerCase();
        return text === val;
      });

    case "contains":
      // For contains, check if any value is in the text (comma-separated)
      const containsValues = rule.matchValue.split(",").map(v => v.trim());
      return containsValues.some(value => {
        const val = rule.caseSensitive ? value : value.toLowerCase();
        return val.length > 0 && text.includes(val);
      });

    case "starts_with":
      const startsValues = rule.matchValue.split(",").map(v => v.trim());
      return startsValues.some(value => {
        const val = rule.caseSensitive ? value : value.toLowerCase();
        return val.length > 0 && text.startsWith(val);
      });

    case "ends_with":
      const endsValues = rule.matchValue.split(",").map(v => v.trim());
      return endsValues.some(value => {
        const val = rule.caseSensitive ? value : value.toLowerCase();
        return val.length > 0 && text.endsWith(val);
      });

    case "regex":
      try {
        const flags = rule.caseSensitive ? "" : "i";
        const regex = new RegExp(rule.matchValue, flags);
        return regex.test(content);
      } catch {
        console.error(`Invalid regex in rule ${rule.id}: ${rule.matchValue}`);
        return false;
      }

    case "contains_number":
      return /\d+/.test(content);

    case "contains_link":
      return /https?:\/\/[^\s]+/i.test(content);

    case "contains_phone":
      return /(\+?\d{1,4}[\s-]?)?\(?\d{1,4}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}/.test(content);

    case "contains_email":
      return /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(content);

    default:
      // Default: treat as contains with comma separation
      const defaultValues = rule.matchValue.split(",").map(v => v.trim());
      return defaultValues.some(value => {
        const val = rule.caseSensitive ? value : value.toLowerCase();
        return val.length > 0 && text.includes(val);
      });
  }
}

/**
 * Process message through the keyword engine
 * Returns the first matching rule (sorted by priority)
 */
export async function processKeywordRules(
  content: string,
  isGroup: boolean,
  platform?: string,
  senderPhone?: string,
  messageType?: string,
  groupId?: string,
  dryRun = false
): Promise<MatchResult> {
  try {
    const rules = await storage.getActiveKeywordRules();
    console.log(`[KeywordEngine] Processing msg: "${content.substring(0, 60)}" | isGroup:${isGroup} | platform:${platform} | groupId:${groupId || "none"} | rules count:${rules.length}`);

    for (const rule of rules) {
      // Check platform filter
      if (rule.platform && platform && rule.platform !== platform) {
        console.log(`[Rule:${rule.id}] SKIP - platform mismatch (rule:${rule.platform} vs msg:${platform})`);
        continue;
      }

      // Check group/private filter
      // IMPORTANT: if targetGroups is explicitly set, bypass applyToGroups flag
      // (user scoped the rule to specific groups — it should always be treated as group-enabled)
      const hasTargetGroups = !!(rule.targetGroups && rule.targetGroups.trim());
      const hasTargetContacts = !!(rule.targetContacts && rule.targetContacts.trim());

      if (isGroup && !rule.applyToGroups && !hasTargetGroups) {
        console.log(`[Rule:${rule.id}] SKIP - applyToGroups=false and no targetGroups set`);
        continue;
      }
      if (!isGroup && !rule.applyToPrivate && !hasTargetContacts) {
        console.log(`[Rule:${rule.id}] SKIP - applyToPrivate=false and no targetContacts set`);
        continue;
      }

      // Check schedule
      if (!isWithinSchedule(rule)) {
        console.log(`[Rule:${rule.id}] SKIP - outside schedule window`);
        continue;
      }

      // Check cooldown
      if (senderPhone && rule.cooldownSeconds > 0 && !checkCooldown(rule.id, senderPhone, rule.cooldownSeconds)) {
        console.log(`[Rule:${rule.id}] SKIP - cooldown active for ${senderPhone}`);
        continue;
      }

      // Check target contacts filter
      if (hasTargetContacts) {
        if (!senderPhone) { console.log(`[Rule:${rule.id}] SKIP - targetContacts set but senderPhone unknown`); continue; }
        const allowed = rule.targetContacts!.split(",").map(s => s.trim()).filter(Boolean);
        if (allowed.length > 0 && !allowed.some(p => senderPhone.includes(p))) {
          console.log(`[Rule:${rule.id}] SKIP - senderPhone ${senderPhone} not in targetContacts [${rule.targetContacts}]`);
          continue;
        }
      }

      // Check target groups filter
      if (hasTargetGroups) {
        if (!isGroup) { console.log(`[Rule:${rule.id}] SKIP - targetGroups set but message is not from a group`); continue; }
        if (!groupId) { console.log(`[Rule:${rule.id}] SKIP - targetGroups set but groupId not available in message`); continue; }
        const allowedGroups = rule.targetGroups!.split(",").map(s => s.trim()).filter(Boolean);
        const normalizedGroupId = groupId.replace(/@g\.us$/i, "");
        const matched = allowedGroups.some(g => {
          const normalizedG = g.replace(/@g\.us$/i, "");
          return groupId === g || groupId.includes(g) || normalizedGroupId === normalizedG;
        });
        if (!matched) {
          console.log(`[Rule:${rule.id}] SKIP - groupId "${groupId}" not in targetGroups [${rule.targetGroups}]`);
          continue;
        }
      }

      // Check message type filter
      if (rule.messageTypeFilter) {
        const allowedTypes = rule.messageTypeFilter.split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
        const msgType = (messageType || "text").toLowerCase();
        if (allowedTypes.length > 0 && !allowedTypes.includes(msgType)) continue;
      }

      // Check if message matches
      if (matchesRule(content, rule)) {
        console.log(`[Rule:${rule.id}] ✅ MATCHED "${rule.name}" | action:${rule.action} | groupId:${groupId || "private"}`);
        // Set cooldown for this sender
        if (!dryRun && senderPhone) setCooldown(rule.id, senderPhone);

        // Increment hit count
        if (!dryRun) await storage.incrementRuleHitCount(rule.id);

        let response: string | undefined;
        const replyDelay = rule.replyDelay || 0;

        switch (rule.action) {
          case "reply_text":
            response = rule.responseText || undefined;
            if (response) response = pickRandomResponse(response, rule.randomResponses);
            break;

          case "reply_template":
            if (rule.templateId) {
              const template = await storage.getTemplate(rule.templateId);
              if (template) {
                response = template.content;
                if (!dryRun) await storage.incrementTemplateUsage(template.id);
              }
            }
            break;

          case "forward_ai":
            return { matched: true, rule, action: "forward_ai", replyDelay };

          case "ignore":
            return { matched: true, rule, action: "ignore" };

          case "block":
            return { matched: true, rule, action: "block" };

          case "escalate":
            response = rule.responseText || "تم تحويل رسالتك للإدارة. سيتم الرد عليك قريباً.";
            if (response) response = pickRandomResponse(response, rule.randomResponses);
            return { matched: true, rule, action: "escalate", response, replyDelay };

          case "notify_admin":
            response = rule.responseText || undefined;
            if (response) response = pickRandomResponse(response, rule.randomResponses);
            return { matched: true, rule, action: "notify_admin", response, replyDelay };

          default:
            response = rule.responseText || undefined;
            if (response) response = pickRandomResponse(response, rule.randomResponses);
        }

        return { matched: true, rule, response, action: rule.action, replyDelay };
      } else {
        console.log(`[Rule:${rule.id}] NO MATCH - "${rule.name}" | matchType:${rule.matchType} | content:"${content.substring(0, 50)}"`);
      }
    }

    console.log(`[KeywordEngine] ❌ No rules matched for: "${content.substring(0, 60)}" | isGroup:${isGroup} | groupId:${groupId || "none"}`);
    return { matched: false };
  } catch (error) {
    console.error("Keyword engine error:", error);
    return { matched: false };
  }
}

/**
 * Check message against blocked words
 */
export async function checkBlockedWords(
  content: string, dryRun = false
): Promise<{ blocked: boolean; word?: string; severity?: string; action?: string }> {
  try {
    const words = await storage.getActiveBlockedWords();

    for (const bw of words) {
      let matched = false;

      switch (bw.matchType) {
        case "exact":
          matched = content.toLowerCase() === bw.word.toLowerCase();
          break;
        case "contains":
          matched = content.toLowerCase().includes(bw.word.toLowerCase());
          break;
        case "regex":
          try {
            matched = new RegExp(bw.word, "i").test(content);
          } catch { matched = false; }
          break;
        default:
          matched = content.toLowerCase().includes(bw.word.toLowerCase());
      }

      if (matched) {
        if (!dryRun) await storage.incrementBlockedWordHitCount(bw.id);
        return { blocked: true, word: bw.word, severity: bw.severity, action: bw.action };
      }
    }

    return { blocked: false };
  } catch (error) {
    console.error("Blocked words check error:", error);
    return { blocked: false };
  }
}

/**
 * Test a message against all rules (for the rule tester in dashboard)
 */
export async function testMessage(content: string, isGroup = false, platform = "whatsapp") {
  const blockedResult = await checkBlockedWords(content, true);
  const keywordResult = blockedResult.blocked ? { matched: false } as MatchResult : await processKeywordRules(content, isGroup, platform, undefined, "text", undefined, true);

  return {
    blockedWords: blockedResult,
    keywordMatch: keywordResult,
    wouldUseAI: !blockedResult.blocked && (!keywordResult.matched || keywordResult.action === "forward_ai"),
    explanation: blockedResult.blocked ? `أوقفت الحماية الرسالة بسبب: ${blockedResult.word}` : keywordResult.matched
      ? `اختيرت القاعدة «${keywordResult.rule?.name}» بأولوية ${keywordResult.rule?.priority}، ونوع مطابقة ${keywordResult.rule?.matchType}. تُنفّذ أول قاعدة متطابقة حسب ترتيب الأولوية.`
      : "لم تتطابق قاعدة نشطة ضمن شروط المنصة والوقت والنطاق. يتوقف استخدام الذكاء الاصطناعي على إعداداته وسلوك البوت.",
    dryRun: true,
  };
}
