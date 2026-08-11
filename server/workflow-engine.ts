/**
 * Workflow Engine - محرك العمليات التفاعلية
 * Manages stateful conversation flows with wait-for-reply, conditions,
 * admin approval, payment requests, variable collection, and more.
 */

import { storage } from "./storage";
import { telegramBotEnhanced as telegramBot } from "./integrations/telegram-bot-enhanced";
import type { WorkflowType, WorkflowStepType, WorkflowSessionType } from "@shared/schema";

// ========================
// TYPES
// ========================
interface StepConfig {
  message?: string;
  imageUrl?: string;
  caption?: string;
  variableName?: string;     // For collect_input: store reply in this variable
  variableValue?: string;    // For set_variable: value to store
  options?: string[];          // For collect_input: valid options (optional)
  validationRegex?: string;   // For collect_input: regex validation
  invalidMessage?: string;    // Message when input is invalid
  timeoutMs?: number;         // For wait_for_reply / collect_input session expiry
  conditionVariable?: string; // For condition: which variable to check
  conditionOperator?: string; // equals, contains, gt, lt, exists
  conditionValue?: string;    // Value to compare against
  trueGotoStep?: number;      // Step order to go to if condition true
  falseGotoStep?: number;     // Step order to go to if condition false
  delayMs?: number;           // For delay step
  telegramMessage?: string;   // For telegram_alert / admin_approval
  approvalMessage?: string;   // Message to send to admins
  paymentDetails?: string;    // Payment instructions
  paymentAmount?: string;     // Payment amount
  currency?: string;          // Payment currency
  proofMessage?: string;      // Ask for payment proof then wait
  apiUrl?: string;            // For api_call
  apiMethod?: string;
  apiBody?: string;
  gotoStep?: number;          // For goto_step
  productCategory?: string;   // For product listing
  menuItems?: { label: string; value: string }[]; // For menu-style options
  createOrder?: boolean;      // For admin_approval: whether to create an order (default true)
  [key: string]: any;
}

interface ProcessResult {
  response: string | null;
  sessionEnded: boolean;
  action?: string;
  /** True when a workflow session consumed this message (even if response is empty). */
  handled?: boolean;
}

const MAX_GOTO_DEPTH = 50;

/** كلمات يخرج بها العميل من الجلسة بدون ما تضيع الرسالة التالية */
const EXIT_KEYWORDS = new Set([
  "الغاء", "إلغاء", "الغاء.", "إلغاء.",
  "cancel", "exit", "quit", "stop",
  "خروج", "وقف", "ايقاف", "إيقاف",
  "0",
]);

// ========================
// WORKFLOW ENGINE
// ========================
class WorkflowEngine {
  /** Serialize session start/resume per phone to avoid duplicate sessions. */
  private phoneLocks = new Map<string, Promise<unknown>>();

  private async withPhoneLock<T>(phone: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.phoneLocks.get(phone) || Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const holding = prev.then(() => gate);
    this.phoneLocks.set(phone, holding);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.phoneLocks.get(phone) === holding) this.phoneLocks.delete(phone);
    }
  }

  private isExitKeyword(content: string): boolean {
    const t = content.trim().toLowerCase();
    return EXIT_KEYWORDS.has(t) || EXIT_KEYWORDS.has(content.trim());
  }

  /**
   * Check if an incoming message triggers any workflow
   * Returns the response to send, or null if no workflow matched
   */
  async processIncomingMessage(
    content: string,
    phone: string,
    senderName?: string,
    isGroup: boolean = false,
    platform: string = "whatsapp"
  ): Promise<ProcessResult | null> {
    try {
      return await this.withPhoneLock(phone, async () => {
        // 1. Check if there's an active session for this phone
        const activeSession = await storage.getActiveSessionForPhone(phone);

        if (activeSession) {
          // Exit keyword cancels the session cleanly
          if (this.isExitKeyword(content)) {
            await this.endSession(activeSession.id, "cancelled");
            return {
              response: "✅ تم إلغاء العملية. تقدر تبدأ من جديد بأي كلمة مفتاحية.",
              sessionEnded: true,
              handled: true,
            };
          }

          const result = await this.resumeSession(activeSession, content, senderName);
          return { ...result, handled: true };
        }

        // 2. No active session — check if message triggers a new workflow
        const activeWorkflows = await storage.getActiveWorkflows();

        for (const workflow of activeWorkflows) {
          if (this.matchesTrigger(workflow, content, isGroup, platform)) {
            const result = await this.startSession(workflow, phone, content, senderName);
            return { ...result, handled: true };
          }
        }

        return null; // No workflow matched
      });
    } catch (error) {
      console.error("[WorkflowEngine] Error processing message:", error);
      return null;
    }
  }

  /**
   * Check if a message matches a workflow's trigger
   */
  private matchesTrigger(workflow: WorkflowType, content: string, isGroup: boolean, platform: string): boolean {
    const triggerConfig = this.parseJSON(workflow.triggerConfig);
    const trigger = workflow.trigger;
    
    switch (trigger) {
      case "keyword": {
        let rawKeywords = triggerConfig?.keywords || [];
        // Handle both array format ["a","b"] and comma-separated string "a,b"
        let keywords: string[];
        if (Array.isArray(rawKeywords)) {
          keywords = rawKeywords.map((k: string) => k.trim().toLowerCase()).filter(Boolean);
        } else {
          keywords = String(rawKeywords).split(",").map((k: string) => k.trim().toLowerCase()).filter(Boolean);
        }
        const matchType = triggerConfig?.matchType || "contains";
        const text = content.toLowerCase();
        
        if (keywords.length === 0) return false;
        
        switch (matchType) {
          case "exact":
            return keywords.some((k: string) => text === k);
          case "starts_with":
            return keywords.some((k: string) => text.startsWith(k));
          case "contains":
          default:
            return keywords.some((k: string) => text.includes(k));
        }
      }
      case "new_message":
        // Trigger on any new message (only private)
        return !isGroup;
      case "regex": {
        try {
          const regex = new RegExp(triggerConfig?.pattern || "", "i");
          return regex.test(content);
        } catch { return false; }
      }
      default:
        return false;
    }
  }

  /**
   * Start a new workflow session
   */
  private async startSession(
    workflow: WorkflowType,
    phone: string,
    triggerMessage: string,
    senderName?: string
  ): Promise<ProcessResult> {
    // Get all steps for this workflow
    const steps = await storage.getWorkflowSteps(workflow.id);
    if (steps.length === 0) {
      return { response: null, sessionEnded: true, handled: true };
    }

    // Drop any stale active sessions for this phone before opening a new one
    await storage.cancelActiveSessionsForPhone(phone);

    // Create session
    const variables: Record<string, string> = {
      _triggerMessage: triggerMessage,
      _phone: phone,
      _name: senderName || phone,
      _startedAt: new Date().toISOString(),
      _workflowName: workflow.name,
    };

    const session = await storage.createWorkflowSession({
      workflowId: workflow.id,
      phone,
      currentStepId: steps[0].id,
      status: "active",
      variables: JSON.stringify(variables),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h expiry
    });

    if (!session) {
      return { response: null, sessionEnded: true };
    }

    // Increment workflow run count
    await storage.incrementWorkflowRunCount(workflow.id);

    // Execute from the first step
    return await this.executeSteps(session, steps, 0, variables);
  }

  /**
   * Match user reply against option list (number, exact, or soft contains)
   */
  private matchOption(userReply: string, options: string[]): string | null {
    const reply = userReply.trim();
    if (!reply) return null;

    const optionIndex = parseInt(reply, 10) - 1;
    if (!Number.isNaN(optionIndex) && String(optionIndex + 1) === reply && optionIndex >= 0 && optionIndex < options.length) {
      return options[optionIndex];
    }

    const lower = reply.toLowerCase();
    const exact = options.find((o) => o.toLowerCase() === lower);
    if (exact) return exact;

    // Soft match: unique contains either way
    const soft = options.filter((o) => {
      const ol = o.toLowerCase();
      return ol.includes(lower) || lower.includes(ol);
    });
    if (soft.length === 1) return soft[0];

    return null;
  }

  /**
   * Resolve options for collect_input — uses config, menuItems, or previous list_products
   * @param preferActive when resuming a wait, reuse the exact list shown to the customer
   */
  private resolveOptions(
    config: StepConfig | null,
    variables: Record<string, string>,
    preferActive: boolean = false
  ): string[] {
    if (preferActive && variables._activeOptions) {
      try {
        const active = JSON.parse(variables._activeOptions);
        if (Array.isArray(active) && active.length > 0) return active.map(String);
      } catch { /* ignore */ }
    }
    if (config?.options && config.options.length > 0) {
      return config.options.map((o) => this.replaceVars(String(o), variables));
    }
    if (config?.menuItems && config.menuItems.length > 0) {
      return config.menuItems.map((m) => this.replaceVars(m.label || m.value, variables));
    }
    if (variables._productOptions) {
      try {
        const parsed = JSON.parse(variables._productOptions);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map(String);
        }
      } catch { /* ignore */ }
    }
    return [];
  }

  /**
   * Resume an existing session when user sends a reply
   */
  private async resumeSession(
    session: WorkflowSessionType,
    userReply: string,
    senderName?: string
  ): Promise<ProcessResult> {
    const steps = await storage.getWorkflowSteps(session.workflowId);
    const variables = this.parseJSON(session.variables) || {};
    
    if (senderName) variables._name = senderName;
    variables._lastReply = userReply;
    variables._lastActivityAt = new Date().toISOString();

    // Find current step
    const currentStepIndex = steps.findIndex(s => s.id === session.currentStepId);
    if (currentStepIndex === -1) {
      await this.endSession(session.id, "completed");
      return { response: null, sessionEnded: true };
    }

    const currentStep = steps[currentStepIndex];
    const config = this.parseJSON(currentStep.config) as StepConfig;

    // Handle based on what we were waiting for
    if (session.status === "waiting_reply") {
      // The current step was a collect_input or wait_for_reply
      if (currentStep.type === "collect_input") {
        const options = this.resolveOptions(config, variables, true);

        if (options.length > 0) {
          const matchedOption = this.matchOption(userReply, options);
          
          if (!matchedOption) {
            const invalidMsg = config.invalidMessage
              || `❌ اختيار غير صحيح. الرجاء اختيار رقم من 1 إلى ${options.length}\nأو اكتب «إلغاء» للخروج.`;
            // Keep waiting — touch activity so session doesn't look stuck
            await storage.updateWorkflowSession(session.id, {
              variables: JSON.stringify(variables),
              status: "waiting_reply",
              currentStepId: currentStep.id,
            });
            return { response: this.replaceVars(invalidMsg, variables), sessionEnded: false };
          }
          
          const varName = config.variableName || "selectedProduct";
          variables[varName] = matchedOption;

          // Convenience aliases for product flows
          const usedProducts = !!variables._productOptions;
          if (varName === "selectedProduct" || usedProducts) {
            variables.selectedProduct = matchedOption;
            variables.product = matchedOption;
            if (variables._productPrices) {
              try {
                const prices = JSON.parse(variables._productPrices) as Record<string, string>;
                if (prices[matchedOption]) {
                  variables.totalPrice = prices[matchedOption];
                }
              } catch { /* ignore */ }
            }
          }

          // Don't leak option lists into later questions
          delete variables._activeOptions;
          if (usedProducts) {
            delete variables._productOptions;
          }
        } else if (config?.validationRegex) {
          try {
            const regex = new RegExp(config.validationRegex);
            if (!regex.test(userReply)) {
              const invalidMsg = config.invalidMessage || "❌ الإدخال غير صالح. حاول مرة أخرى.\nأو اكتب «إلغاء» للخروج.";
              await storage.updateWorkflowSession(session.id, {
                variables: JSON.stringify(variables),
              });
              return { response: this.replaceVars(invalidMsg, variables), sessionEnded: false };
            }
          } catch { /* skip validation if regex is invalid */ }
          
          if (config.variableName) {
            variables[config.variableName] = userReply;
          }
        } else {
          // Free text — store directly
          if (config.variableName) {
            variables[config.variableName] = userReply;
          }
        }
      } else if (currentStep.type === "wait_for_reply" || currentStep.type === "send_payment") {
        // Store reply (payment proof or free wait)
        const varName = config?.variableName || (currentStep.type === "send_payment" ? "payment_proof" : undefined);
        if (varName) {
          variables[varName] = userReply;
        }
      }

      // Save variables and advance to next step
      await storage.updateWorkflowSession(session.id, {
        variables: JSON.stringify(variables),
        status: "active",
      });

      // Execute from the next step
      return await this.executeSteps(
        { ...session, variables: JSON.stringify(variables) },
        steps,
        currentStepIndex + 1,
        variables
      );
    }

    if (session.status === "waiting_approval") {
      // User sent a message while waiting for admin approval — keep session alive
      await storage.updateWorkflowSession(session.id, {
        variables: JSON.stringify(variables),
      });
      const orderHint = variables._orderNumber ? ` (طلب ${variables._orderNumber})` : "";
      return { 
        response: `⏳ طلبك قيد المراجعة من الإدارة${orderHint}. سيتم إبلاغك فور الرد.\n\n💡 اكتب «إلغاء» لإلغاء الطلب.`, 
        sessionEnded: false 
      };
    }

    // Default: try to advance
    return await this.executeSteps(session, steps, currentStepIndex + 1, variables);
  }

  /**
   * Execute workflow steps starting from a given index
   * Stops at wait-for-reply, condition branching, or end of steps
   */
  private async executeSteps(
    session: WorkflowSessionType,
    steps: WorkflowStepType[],
    startIndex: number,
    variables: Record<string, string>,
    depth: number = 0
  ): Promise<ProcessResult> {
    if (depth > MAX_GOTO_DEPTH) {
      console.error(`[WorkflowEngine] Goto depth exceeded (${MAX_GOTO_DEPTH}) for session ${session.id}`);
      await this.endSession(session.id, "cancelled");
      return {
        response: "⚠️ توقفت العملية بسبب حلقة تكرار. تواصل مع الدعم.",
        sessionEnded: true,
        handled: true,
      };
    }

    const responses: string[] = [];

    for (let i = startIndex; i < steps.length; i++) {
      const step = steps[i];
      if (!step.enabled) continue;

      const config = this.parseJSON(step.config) as StepConfig;

      switch (step.type) {
        case "send_message": {
          const msg = this.replaceVars(config?.message || "", variables);
          if (msg) responses.push(msg);
          break;
        }

        case "send_image": {
          const caption = this.replaceVars(config?.caption || "", variables);
          const imageUrl = config?.imageUrl ? this.replaceVars(config.imageUrl, variables) : "";
          if (imageUrl) {
            try {
              const { whatsappService } = await import("./integrations/whatsapp");
              const phone = session.phone.includes("@") ? session.phone : `${session.phone}@c.us`;
              await whatsappService.sendMessage({
                to: phone,
                message: caption || "",
                mediaUrl: imageUrl,
                caption: caption || undefined,
              });
            } catch (e) {
              console.error("[WorkflowEngine] send_image error:", e);
              responses.push(caption ? `📷 ${caption}\n${imageUrl}` : `📷 ${imageUrl}`);
            }
          } else if (caption) {
            responses.push(caption);
          }
          break;
        }

        case "delay": {
          const delayMs = config?.delayMs || 1000;
          await new Promise(resolve => setTimeout(resolve, Math.min(delayMs, 10000)));
          break;
        }

        case "set_variable": {
          const rawValue = config?.variableValue ?? config?.message;
          if (config?.variableName && rawValue !== undefined && rawValue !== null && rawValue !== "") {
            variables[config.variableName] = this.replaceVars(String(rawValue), variables);
          }
          await storage.updateWorkflowSession(session.id, {
            variables: JSON.stringify(variables),
          });
          break;
        }

        case "end_flow": {
          const msg = this.replaceVars(config?.message || "", variables);
          if (msg) responses.push(msg);
          await storage.updateWorkflowSession(session.id, {
            variables: JSON.stringify(variables),
          });
          await this.endSession(session.id, "completed");
          return {
            response: responses.length > 0 ? responses.join("\n\n") : null,
            sessionEnded: true,
            handled: true,
          };
        }

        case "collect_input":
        case "wait_for_reply": {
          // Send prompt message first
          let promptMsg = this.replaceVars(config?.message || "", variables);
          const options = this.resolveOptions(config, variables);
          
          // If there are options, format them as a numbered list
          if (options.length > 0) {
            // Persist resolved options so resume matches the same list
            variables._activeOptions = JSON.stringify(options);
            const optionsList = options
              .map((opt: string, idx: number) => `${idx + 1}. ${opt}`)
              .join("\n");
            promptMsg = promptMsg ? `${promptMsg}\n\n${optionsList}` : optionsList;
            if (!promptMsg.includes("إلغاء") && !promptMsg.includes("الغاء")) {
              promptMsg += `\n\n0️⃣ إلغاء`;
            }
          } else {
            delete variables._activeOptions;
          }
          
          if (promptMsg) responses.push(promptMsg);

          const timeoutMs = config?.timeoutMs && Number(config.timeoutMs) > 0
            ? Number(config.timeoutMs)
            : 24 * 60 * 60 * 1000;

          // Update session to waiting state
          await storage.updateWorkflowSession(session.id, {
            currentStepId: step.id,
            status: "waiting_reply",
            variables: JSON.stringify(variables),
            expiresAt: new Date(Date.now() + timeoutMs),
          });

          return { 
            response: responses.join("\n\n"), 
            sessionEnded: false,
            handled: true,
          };
        }

        case "condition": {
          const varName = config?.conditionVariable || "";
          const operator = config?.conditionOperator || "equals";
          const compareValue = this.replaceVars(config?.conditionValue || "", variables);
          const currentValue = variables[varName] || "";
          
          let conditionMet = false;
          
          switch (operator) {
            case "equals":
              conditionMet = currentValue.toLowerCase() === compareValue.toLowerCase();
              break;
            case "not_equals":
              conditionMet = currentValue.toLowerCase() !== compareValue.toLowerCase();
              break;
            case "contains":
              conditionMet = currentValue.toLowerCase().includes(compareValue.toLowerCase());
              break;
            case "gt":
              conditionMet = parseFloat(currentValue) > parseFloat(compareValue);
              break;
            case "lt":
              conditionMet = parseFloat(currentValue) < parseFloat(compareValue);
              break;
            case "exists":
              conditionMet = currentValue.length > 0;
              break;
            default:
              conditionMet = currentValue === compareValue;
          }

          // Jump only when an explicit target stepOrder is set (1-based)
          const targetStep = conditionMet ? config?.trueGotoStep : config?.falseGotoStep;
          if (targetStep !== undefined && targetStep !== null && String(targetStep) !== "") {
            const targetOrder = Number(targetStep);
            const targetIndex = steps.findIndex(s => s.stepOrder === targetOrder);
            if (targetIndex >= 0) {
              return await this.executeSteps(session, steps, targetIndex, variables, depth + 1);
            }
          }
          // No jump → continue to next step
          break;
        }

        case "admin_approval": {
          // Send approval request to Telegram
          const approvalMsg = this.replaceVars(
            config?.approvalMessage || `🔔 طلب موافقة جديد\n\nمن: {{_name}} ({{_phone}})`,
            variables
          );
          
          const shouldCreateOrder = config?.createOrder !== false;
          const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}`;
          const productName = variables.selectedProduct || variables.product || "";
          
          if (shouldCreateOrder) {
            try {
              await storage.createOrder({
                orderNumber,
                phone: session.phone,
                customerName: variables._name || session.phone,
                productName: productName,
                totalPrice: variables.totalPrice || "",
                status: "admin_review",
                workflowSessionId: session.id,
              } as any);
            } catch (e) {
              console.error("[WorkflowEngine] Order creation error:", e);
            }
            variables._orderNumber = orderNumber;
          } else {
            variables._orderNumber = orderNumber;
            // Still create a lightweight order so approve/reject callbacks work
            try {
              await storage.createOrder({
                orderNumber,
                phone: session.phone,
                customerName: variables._name || session.phone,
                productName: productName || variables._workflowName || "موافقة",
                status: "admin_review",
                workflowSessionId: session.id,
              } as any);
            } catch (e) {
              console.error("[WorkflowEngine] Order creation error:", e);
            }
          }

          // Send to Telegram admin WITH inline approve/reject buttons
          const productLine = productName ? `\n🛒 المنتج: ${productName}` : "";
          const priceLine = variables.totalPrice ? `\n💰 المبلغ: ${variables.totalPrice}` : "";
          const telegramText =
            `${approvalMsg}\n\n📦 رقم الطلب: ${orderNumber}${productLine}${priceLine}\n\n👇 اضغط زر الموافقة أو الرفض:`;
          
          try {
            await telegramBot.notifyOrderApproval(telegramText, orderNumber);
          } catch (e) {
            console.error("[WorkflowEngine] Telegram notify error:", e);
            try {
              await telegramBot.notifyAdmin(
                "طلب موافقة",
                `${telegramText}\n\n✅ /approve_${orderNumber}\n❌ /reject_${orderNumber}`
              );
            } catch (e2) {
              console.error("[WorkflowEngine] Telegram fallback notify error:", e2);
            }
          }

          // Tell the user their request is being reviewed
          const userMsg = this.replaceVars(
            config?.message || "✅ تم استلام طلبك برقم {{_orderNumber}}. سيتم مراجعته والرد عليك قريباً.",
            variables
          );
          if (userMsg) responses.push(userMsg);

          // Update session to waiting_approval — extend expiry so it doesn't die mid-review
          await storage.updateWorkflowSession(session.id, {
            currentStepId: step.id,
            status: "waiting_approval",
            variables: JSON.stringify(variables),
            expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
          });

          return { 
            response: responses.join("\n\n"), 
            sessionEnded: false,
            action: "waiting_approval",
            handled: true,
          };
        }

        case "send_payment": {
          const amount = config?.paymentAmount || variables.totalPrice || "";
          const currency = config?.currency || "";
          const paymentMsg = this.replaceVars(
            config?.paymentDetails || "💰 يرجى تحويل المبلغ {{paymentAmount}} {{currency}} إلى الحساب التالي:\n[تفاصيل الحساب]",
            { ...variables, paymentAmount: amount, currency }
          );
          if (paymentMsg) responses.push(paymentMsg);

          // If proofMessage is set, pause for customer proof (image/text)
          if (config?.proofMessage) {
            const proofMsg = this.replaceVars(config.proofMessage, variables);
            if (proofMsg) responses.push(proofMsg);

            const timeoutMs = config?.timeoutMs && Number(config.timeoutMs) > 0
              ? Number(config.timeoutMs)
              : 24 * 60 * 60 * 1000;

            await storage.updateWorkflowSession(session.id, {
              currentStepId: step.id,
              status: "waiting_reply",
              variables: JSON.stringify(variables),
              expiresAt: new Date(Date.now() + timeoutMs),
            });

            return {
              response: responses.join("\n\n"),
              sessionEnded: false,
              handled: true,
            };
          }
          break;
        }

        case "telegram_alert": {
          const alertMsg = this.replaceVars(config?.telegramMessage || config?.message || "", variables);
          if (alertMsg) {
            try {
              await telegramBot.notifyAdmin("تنبيه Workflow", alertMsg);
            } catch (e) {
              console.error("[WorkflowEngine] Telegram alert error:", e);
            }
          }
          break;
        }

        case "api_call": {
          if (config?.apiUrl) {
            try {
              const url = this.replaceVars(config.apiUrl, variables);
              const method = config.apiMethod || "GET";
              const body = config.apiBody ? this.replaceVars(config.apiBody, variables) : undefined;
              
              const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: method !== "GET" ? body : undefined,
              });
              
              const data = await res.text();
              variables._apiResponse = data;
              await storage.updateWorkflowSession(session.id, {
                variables: JSON.stringify(variables),
              });
            } catch (e) {
              console.error("[WorkflowEngine] API call error:", e);
              variables._apiResponse = "error";
            }
          }
          break;
        }

        case "goto_step": {
          const targetOrder = config?.gotoStep;
          if (targetOrder !== undefined && targetOrder !== null && String(targetOrder) !== "") {
            const targetIdx = steps.findIndex(s => s.stepOrder === Number(targetOrder));
            if (targetIdx >= 0) {
              return await this.executeSteps(session, steps, targetIdx, variables, depth + 1);
            }
          }
          break;
        }

        case "create_order": {
          const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}`;
          try {
            await storage.createOrder({
              orderNumber,
              phone: session.phone,
              customerName: variables._name || session.phone,
              productName: variables.selectedProduct || variables.product || "",
              totalPrice: variables.totalPrice || config?.paymentAmount || "",
              status: "pending",
              workflowSessionId: session.id,
            } as any);
            variables._orderNumber = orderNumber;
          } catch (e) {
            console.error("[WorkflowEngine] Create order error:", e);
          }
          
          const confirmMsg = this.replaceVars(config?.message || `✅ تم إنشاء طلبك رقم: ${orderNumber}`, variables);
          if (confirmMsg) responses.push(confirmMsg);
          break;
        }

        case "list_products": {
          try {
            const productList = await storage.getProducts({ isActive: true, category: config?.productCategory });
            if (productList.length > 0) {
              const listMsg = productList.map((p, idx) => 
                `${idx + 1}. ${p.name}${p.price ? ` - ${p.price}` : ""}${p.description ? `\n   ${p.description}` : ""}`
              ).join("\n");
              
              const header = this.replaceVars(config?.message || "📋 المنتجات المتاحة:", variables);
              responses.push(`${header}\n\n${listMsg}`);
              
              // Store product names + prices for next collect_input (auto-wired)
              variables._productOptions = JSON.stringify(productList.map(p => p.name));
              const priceMap: Record<string, string> = {};
              for (const p of productList) {
                if (p.price) priceMap[p.name] = p.price;
              }
              variables._productPrices = JSON.stringify(priceMap);
            } else {
              responses.push("عذراً، لا توجد منتجات متاحة حالياً.");
            }
          } catch (e) {
            console.error("[WorkflowEngine] List products error:", e);
          }
          break;
        }

        default:
          console.log(`[WorkflowEngine] Unknown step type: ${step.type}`);
      }
    }

    // If we reached the end of all steps, session is complete
    await this.endSession(session.id, "completed");
    await storage.updateWorkflowSession(session.id, {
      variables: JSON.stringify(variables),
    });

    return {
      response: responses.length > 0 ? responses.join("\n\n") : null,
      sessionEnded: true,
      handled: true,
    };
  }

  /**
   * Handle admin approval/rejection from Telegram (commands or buttons)
   */
  async handleAdminAction(orderNumber: string, action: "approve" | "reject", adminNote?: string): Promise<string> {
    try {
      const order = await storage.getOrderByNumber(orderNumber);
      if (!order) return `❌ الطلب ${orderNumber} غير موجود`;
      
      if (order.status !== "admin_review" && order.status !== "pending") {
        return `⚠️ الطلب ${orderNumber} تمت معالجته مسبقاً (${order.status})`;
      }

      // Update order status
      const newStatus = action === "approve" ? "approved" : "rejected";
      await storage.updateOrder(order.id, {
        status: newStatus,
        adminNotes: adminNote,
        approvedAt: action === "approve" ? new Date() : null,
      });

      // Find the associated workflow session
      if (order.workflowSessionId) {
        const session = await storage.getWorkflowSession(order.workflowSessionId);
        if (session && session.status === "waiting_approval") {
          const variables = this.parseJSON(session.variables) || {};
          variables._approvalResult = action;
          variables._adminNote = adminNote || "";

          const steps = await storage.getWorkflowSteps(session.workflowId);
          const currentStepIndex = steps.findIndex(s => s.id === session.currentStepId);
          
          // Resume execution from the step after admin_approval
          if (currentStepIndex >= 0) {
            await storage.updateWorkflowSession(session.id, {
              status: "active",
              variables: JSON.stringify(variables),
            });

            const result = await this.executeSteps(session, steps, currentStepIndex + 1, variables);
            
            // Send the response to the user via WhatsApp
            if (result.response) {
              try {
                const { whatsappService } = await import("./integrations/whatsapp");
                const phone = session.phone.includes("@") ? session.phone : `${session.phone}@c.us`;
                await whatsappService.sendMessage({ to: phone, message: result.response });
              } catch (e) {
                console.error("[WorkflowEngine] Send approval response error:", e);
              }
            }
          }
        } else if (session && session.status !== "waiting_approval") {
          return `⚠️ الجلسة المرتبطة ليست بانتظار الموافقة (الحالة: ${session.status})`;
        }
      }

      const emoji = action === "approve" ? "✅" : "❌";
      const actionText = action === "approve" ? "تمت الموافقة" : "تم الرفض";
      return `${emoji} ${actionText} على الطلب ${orderNumber}`;
    } catch (error) {
      console.error("[WorkflowEngine] Admin action error:", error);
      return `❌ خطأ في معالجة الطلب: ${(error as Error).message}`;
    }
  }

  /**
   * End a session
   */
  private async endSession(sessionId: number, status: string = "completed") {
    await storage.updateWorkflowSession(sessionId, {
      status,
      completedAt: new Date(),
    });
  }

  /**
   * Clean up expired sessions
   */
  async cleanupExpiredSessions(): Promise<number> {
    try {
      const sessions = await storage.getWorkflowSessions({ status: "active" });
      const waitingReply = await storage.getWorkflowSessions({ status: "waiting_reply" });
      const waitingApproval = await storage.getWorkflowSessions({ status: "waiting_approval" });
      const allActive = [...sessions, ...waitingReply, ...waitingApproval];
      
      let cleaned = 0;
      const now = new Date();
      
      for (const s of allActive) {
        if (s.expiresAt && new Date(s.expiresAt) < now) {
          await this.endSession(s.id, "expired");
          cleaned++;
        }
      }
      
      if (cleaned > 0) {
        console.log(`[WorkflowEngine] Cleaned ${cleaned} expired sessions`);
      }
      return cleaned;
    } catch (e) {
      console.error("[WorkflowEngine] Cleanup error:", e);
      return 0;
    }
  }

  /**
   * Replace {{variable}} placeholders in text
   */
  private replaceVars(text: string, variables: Record<string, string>): string {
    return text.replace(/\{\{(\w+)\}\}/g, (match, varName) => {
      return variables[varName] !== undefined ? variables[varName] : match;
    });
  }

  /**
   * Safely parse JSON
   */
  private parseJSON(str: string | null | undefined): any {
    if (!str) return {};
    try {
      return JSON.parse(str);
    } catch {
      return {};
    }
  }
}

// Singleton
export const workflowEngine = new WorkflowEngine();

// Cleanup expired sessions every 30 minutes
setInterval(() => {
  workflowEngine.cleanupExpiredSessions().catch(console.error);
}, 30 * 60 * 1000);

export default workflowEngine;
