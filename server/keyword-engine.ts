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
  platform?: string
): Promise<MatchResult> {
  try {
    const rules = await storage.getActiveKeywordRules();

    for (const rule of rules) {
      // Check platform filter
      if (rule.platform && platform && rule.platform !== platform) continue;

      // Check group/private filter
      if (isGroup && !rule.applyToGroups) continue;
      if (!isGroup && !rule.applyToPrivate) continue;

      // Check if message matches
      if (matchesRule(content, rule)) {
        // Increment hit count
        await storage.incrementRuleHitCount(rule.id);

        let response: string | undefined;

        switch (rule.action) {
          case "reply_text":
            response = rule.responseText || undefined;
            break;

          case "reply_template":
            if (rule.templateId) {
              const template = await storage.getTemplate(rule.templateId);
              if (template) {
                response = template.content;
                await storage.incrementTemplateUsage(template.id);
              }
            }
            break;

          case "forward_ai":
            // Return with action = "forward_ai" so the router knows to use AI
            return { matched: true, rule, action: "forward_ai" };

          case "ignore":
            return { matched: true, rule, action: "ignore" };

          case "block":
            return { matched: true, rule, action: "block" };

          case "escalate":
            return { matched: true, rule, action: "escalate", response: rule.responseText || "تم تحويل رسالتك للإدارة. سيتم الرد عليك قريباً." };

          case "notify_admin":
            return { matched: true, rule, action: "notify_admin" };

          default:
            response = rule.responseText || undefined;
        }

        return { matched: true, rule, response, action: rule.action };
      }
    }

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
  content: string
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
        await storage.incrementBlockedWordHitCount(bw.id);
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
  const blockedResult = await checkBlockedWords(content);
  const keywordResult = await processKeywordRules(content, isGroup, platform);

  return {
    blockedWords: blockedResult,
    keywordMatch: keywordResult,
    wouldUseAI: !keywordResult.matched || keywordResult.action === "forward_ai",
  };
}
