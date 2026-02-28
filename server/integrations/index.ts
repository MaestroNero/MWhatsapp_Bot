/**
 * Integrations Index
 * Export all integration modules
 */

export { whatsappService, type WhatsAppMessage, type WhatsAppStatus } from "./whatsapp";
export { default as whatsappRoutes, setupWhatsAppHandler } from "./whatsapp-routes";
export { telegramBot } from "./telegram-bot";
export { default as telegramRoutes } from "./telegram-routes";
