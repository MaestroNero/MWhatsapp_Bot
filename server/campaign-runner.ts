import type { CampaignRecipient } from "../shared/campaigns";
export interface CampaignControl { aborted: boolean; paused: boolean; }
/** Transport-independent sender. Successful recipients are immutable across retries. */
export async function runCampaign(options: {
  recipients: CampaignRecipient[]; control: CampaignControl; delay: number;
  send: (recipient: CampaignRecipient) => Promise<void>;
  persist: (recipient: CampaignRecipient) => Promise<void>;
  wait?: (ms: number) => Promise<void>;
}) {
  const wait = options.wait || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const targets = options.recipients.filter(r => r.status !== "sent");
  for (let i = 0; i < targets.length; i++) {
    while (options.control.paused && !options.control.aborted) await wait(250);
    if (options.control.aborted) break;
    const recipient = targets[i];
    try { await options.send(recipient); recipient.status = "sent"; delete recipient.error; }
    catch (error: any) { recipient.status = "failed"; recipient.error = error?.message || "تعذر الإرسال"; }
    // If persistence fails, stop before attempting any other recipient.
    await options.persist(recipient);
    if (i < targets.length - 1 && !options.control.aborted) await wait(options.delay);
  }
}
