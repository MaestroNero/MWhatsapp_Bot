export interface CampaignRecipient {
  phone: string;
  name?: string;
  status: "pending" | "sent" | "failed";
  error?: string;
}
export function campaignOutcome(recipients: CampaignRecipient[], aborted = false) {
  if (aborted) return "aborted";
  if (recipients.some(r => r.status === "pending")) return "interrupted";
  const failed = recipients.filter(r => r.status === "failed").length;
  return failed === recipients.length ? "failed" : failed ? "partial" : "completed";
}
export function campaignCounts(recipients: CampaignRecipient[]) {
  return { total: recipients.length, sent: recipients.filter(r => r.status === "sent").length,
    failed: recipients.filter(r => r.status === "failed").length,
    pending: recipients.filter(r => r.status === "pending").length };
}
