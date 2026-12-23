import { EmailLog } from "./emailLog.model.js";

export type MailingProgress = { waiting: number; sent: number; failed: number; bounced: number };

// How far each mailing has got, counted from the email log by batch (an announcement's or
// a report-card mailing's id).
export async function mailingProgress(ids: string[]) {
  const progress = new Map<string, MailingProgress>();
  if (ids.length === 0) return progress;
  const counts = await EmailLog.aggregate<{ _id: { batch: string; status: string }; count: number }>([
    { $match: { batch: { $in: ids } } },
    { $group: { _id: { batch: "$batch", status: "$status" }, count: { $sum: 1 } } },
  ]);
  for (const { _id, count } of counts) {
    const row = progress.get(_id.batch) ?? { waiting: 0, sent: 0, failed: 0, bounced: 0 };
    if (_id.status === "queued" || _id.status === "sending") row.waiting += count;
    else if (_id.status === "failed") row.failed += count;
    else if (_id.status === "bounced") row.bounced += count;
    else row.sent += count; // sent, or printed in development mode
    progress.set(_id.batch, row);
  }
  return progress;
}
