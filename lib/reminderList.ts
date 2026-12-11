import { familyDebts, type FamilyDebt, type Model } from '@/lib/billing';
import { chargeTrigger, reminderDue, type DueState } from '@/lib/reminders';
import { reminderBody } from '@/lib/messages';
import type { ReminderHistory } from '@/lib/data';

export type FamilyReminder = { d: FamilyDebt; body: string; campOnly: boolean; due: DueState; sends: number; opened: string | null };

/** Every family that owes, with its reminder message and where it stands (due / sent / waiting). */
export function familyReminders(m: Model, byPayer: Map<string, ReminderHistory>): FamilyReminder[] {
  const ends = new Map(m.activities.map((a) => [a.id, a.end_date]));
  return familyDebts(m).map((d) => {
    const triggers = d.charges.map((c) => chargeTrigger({ ...c, endDate: ends.get(c.activityId) }, m.settings.reminder_day)).filter((t) => t !== null);
    const hist = byPayer.get(d.payerId);
    const due = reminderDue(triggers, hist?.sent[0] ?? null, m.today);
    // confirmed sends for the debt that's open now
    const since = triggers.map((t) => t.date).sort()[0] || m.today;
    const sends = (hist?.sent || []).filter((x) => x >= since).length;
    return { d, body: reminderBody(d), campOnly: d.charges.every((c) => !c.isClass), due, sends, opened: hist?.opened ?? null };
  });
}
