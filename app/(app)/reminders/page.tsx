import Link from 'next/link';
import { loadModel, loadReminderLog } from '@/lib/data';
import { fmtMoney, greetName } from '@/lib/billing';
import { fmtDate } from '@/lib/dates';
import { addDays, type DueState } from '@/lib/reminders';
import { familyReminders } from '@/lib/reminderList';
import { Dot, PageHeader } from '@/components/ui';
import { OpeningEditor, ReminderCopy, ReminderOpening, ReminderText, ReminderWaParents } from '@/components/ReminderOpening';
import { ReminderConfirm } from '@/components/ReminderConfirm';

type SP = { p?: string; show?: string };

export default async function RemindersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const m = await loadModel();
  const log = await loadReminderLog(addDays(m.today, -60));
  const all = familyReminders(m, log.byPayer);
  const show: DueState['state'] = sp.show === 'sent' ? 'sent' : sp.show === 'waiting' ? 'waiting' : 'due';
  const list = all.filter((x) => x.due.state === show);
  const count = (st: DueState['state']) => all.filter((x) => x.due.state === st).length;
  const TABS: { key: DueState['state']; label: string; empty: string }[] = [
    { key: 'due', label: 'לשלוח היום', empty: 'אין למי לשלוח היום' },
    { key: 'sent', label: 'נשלח', empty: 'אין תזכורות שנשלחו ועוד לא הגיע זמנן שוב' },
    { key: 'waiting', label: 'ממתין', empty: 'אין חובות שעוד לא הגיע זמן התזכורת שלהם' },
  ];
  const sel = all.find((x) => x.d.payerId === sp.p) || list[0];
  const total = all.reduce((t, x) => t + x.d.total, 0);
  const chargeCount = all.reduce((t, x) => t + x.d.charges.length, 0);
  const q = (patch: SP) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ p: sp.p, show: sp.show, ...patch })) if (v) p.set(k, v);
    return `/reminders${p.size ? '?' + p : ''}`;
  };

  return (
    <ReminderOpening>
      <PageHeader title="תזכורות תשלום בוואטסאפ" sub={<><span className="hidden md:inline">אני מאגדת את כל החובות לפי הורה משלם — כל הילדים, הפעילויות והחודשים שכבר התחילו, בהודעה אחת</span><span className="md:hidden">הודעה אחת לכל משפחה — כל הילדים והחודשים שהתחילו</span></>} />

      <div role="status" className="flex items-center gap-3 px-3.5 md:px-4 py-2.5 md:py-3 rounded-[14px] bg-accent-soft text-accent-dark text-[13px] md:text-sm leading-normal">
        {all.length ? <span>סיימתי לחשב: <b>{all.length} משפחות</b>, <b>{chargeCount} חיובים פתוחים</b>, סה״כ <b>{fmtMoney(total)}</b> (עד {fmtDate(m.today)})</span> : <span>אין חובות פתוחים — אין למי לשלוח תזכורת</span>}
      </div>

      {log.error && <div role="alert" className="px-4 py-3 rounded-[14px] bg-bad-soft text-bad text-sm">לא הצלחתי לקרוא את יומן התזכורות (reminder_log): {log.error} — כל המשפחות מוצגות כאילו לא נשלחה תזכורת</div>}

      {all.length > 0 && <OpeningEditor />}

      <div className="flex flex-wrap gap-4 items-start">
        {/* phones: no outer card — each family is its own card */}
        <section aria-labelledby="fam-h" className="card flex-[3_1_480px] min-w-0 flex flex-col gap-3 max-md:!bg-transparent max-md:!border-0 max-md:!p-0">
          <div className="flex flex-wrap justify-between items-center gap-2.5">
            <h2 id="fam-h" className="m-0 text-[19px] max-md:sr-only">חוב לפי משפחה</h2>
            <div role="group" aria-label="סינון" className="flex gap-1.5 max-md:w-full [&>*]:max-md:flex-1 [&>*]:max-md:justify-center">
              {TABS.map((t) => (
                <Link key={t.key} href={q({ show: t.key === 'due' ? undefined : t.key, p: undefined })} aria-current={show === t.key ? 'true' : undefined}
                  className={`chip min-h-10 border no-underline text-ink ${show === t.key ? 'border-accent bg-accent-soft' : 'border-line-strong bg-white'}`}>{t.label} · {count(t.key)}</Link>
              ))}
            </div>
          </div>
          <ul className="list-none m-0 p-0 flex flex-col gap-2.5">
            {list.map(({ d, body, campOnly, due, sends, opened }) => {
              const on = sel?.d.payerId === d.payerId;
              const again = sends > 0;
              return (
                <li key={d.payerId} className={`rounded-2xl md:rounded-[14px] px-3.5 py-3 flex flex-col gap-2.5 ${on ? 'border-2 border-accent bg-white md:bg-[#F7F8FF]' : 'border border-line bg-white'}`}>
                  <div className="flex flex-wrap items-center gap-3">
                    <Link href={q({ p: d.payerId })} aria-expanded={on} title={`אציג את ההודעה של ${d.payer?.name || ''}`} className="flex-[1_1_220px] min-w-0 min-h-11 flex flex-col no-underline text-ink">
                      <span className="font-semibold">{d.payer?.name || 'ללא משלם/ת'} <span className="font-normal text-muted">· {d.childFirstNames.join(', ')}{d.charges.length > 1 ? ` · ${d.charges.length} חיובים` : ''}</span></span>
                      <span className="text-[13px] text-muted" dir="ltr">{d.payer?.phone || 'אין טלפון'}</span>
                    </Link>
                    <span className="flex flex-col min-w-[92px]"><span className="text-xs text-muted">חוב משפחתי</span><b className="text-lg">{fmtMoney(d.total)}</b></span>
                    <span className="hidden md:inline-flex gap-2"><ReminderWaParents payer={d.payer} others={d.others} body={body} campOnly={campOnly} payerId={d.payerId} total={d.total} label={again ? 'שוב' : 'פתיחה'} title={`אפתח את WhatsApp עם ההודעה המוכנה ל${d.payer?.name || ''}`} /></span>
                  </div>
                  <DueLine due={due} sends={sends} />
                  {/* the "נשלח?" question sits with the message; other rows just flag it */}
                  {opened && !on && <Link href={q({ p: d.payerId })} className="self-start chip bg-warn-soft text-warn no-underline max-md:!text-xs" title="אציג את ההודעה ואת השאלה אם נשלחה">נפתח, לא אושר · נשלח?</Link>}
                  <div className="flex flex-wrap gap-1.5">
                    {d.charges.map((c) => <span key={c.linkId} className="chip bg-page max-md:!text-xs"><Dot color={c.color} size={8} />{c.childFirst} · {c.label} · <b>{fmtMoney(c.due)}</b></span>)}
                  </div>
                  {/* phones: the open family shows its message right here */}
                  {on && (
                    <div className="md:hidden bg-[#ECE5DA] rounded-[14px] p-3 flex flex-col gap-2.5">
                      <div className="self-start max-w-[94%] bg-[#D9FDD3] rounded-[10px] px-3 py-2.5 text-sm leading-relaxed whitespace-pre-line"><ReminderText name={greetName(d)} body={body} campOnly={campOnly} /></div>
                      <span className="self-start"><ReminderCopy name={greetName(d)} body={body} campOnly={campOnly} payerId={d.payerId} total={d.total} /></span>
                      {opened && <ReminderConfirm payerId={d.payerId} openedAt={opened} />}
                    </div>
                  )}
                  <div className="md:hidden flex items-center gap-2">
                    <span className="flex-1" />
                    <ReminderWaParents payer={d.payer} others={d.others} body={body} campOnly={campOnly} payerId={d.payerId} total={d.total} label={again ? 'שליחה שוב' : 'פתיחה בוואטסאפ'} title={`אפתח את WhatsApp עם ההודעה המוכנה ל${d.payer?.name || ''}`} />
                  </div>
                </li>
              );
            })}
            {!list.length && <li className="text-muted py-2">{TABS.find((t) => t.key === show)!.empty}</li>}
          </ul>
        </section>

        {sel && (
          <section aria-labelledby="msg-h" className="flex-[2_1_340px] min-w-0 rounded-[18px] p-5 bg-[#ECE5DA] hidden md:flex flex-col gap-3 md:sticky md:top-4">
            <div className="flex justify-between items-center gap-2">
              <h2 id="msg-h" className="m-0 text-[17px] text-[#2B2722]">ההודעה ל{sel.d.payer?.name || ''}</h2>
              <span className="text-[13px] text-[#4A453C]">{sel.d.charges.length} חיובים</span>
            </div>
            {/* the buttons span exactly the bubble's width: WhatsApp grows, copy keeps its size */}
            <div className="self-start max-w-[94%] flex flex-col gap-3">
              <div className="bg-[#D9FDD3] rounded-xl px-3.5 py-3 text-[15px] leading-relaxed whitespace-pre-line"><ReminderText name={greetName(sel.d)} body={sel.body} campOnly={sel.campOnly} /></div>
              <div className="flex flex-wrap gap-2">
                <ReminderWaParents payer={sel.d.payer} others={sel.d.others} body={sel.body} campOnly={sel.campOnly} payerId={sel.d.payerId} total={sel.d.total} label="פתיחה ב-WhatsApp" className="btn-wa flex-1 justify-center" title="אפתח את WhatsApp Web או את האפליקציה" />
                <ReminderCopy name={greetName(sel.d)} body={sel.body} campOnly={sel.campOnly} payerId={sel.d.payerId} total={sel.d.total} />
              </div>
              {sel.opened && <ReminderConfirm payerId={sel.d.payerId} openedAt={sel.opened} />}
            </div>
          </section>
        )}
      </div>
    </ReminderOpening>
  );
}

/** Why the family is listed where it is: due now (and why), sent (and when it's due again), or waiting. */
function DueLine({ due, sends }: { due: DueState; sends: number }) {
  const times = sends > 1 ? ` · פעם ${sends}` : '';
  if (due.state === 'due') return <span className="self-start chip bg-bad-soft text-bad max-md:!text-xs">לשלוח היום · {due.reason}{times}</span>;
  if (due.state === 'sent') return <span className="self-start chip bg-accent-soft text-accent-dark max-md:!text-xs">{due.reason}{times}{due.nextDate ? ` · שוב ב-${fmtDate(due.nextDate).slice(0, 5)}` : ''}</span>;
  return <span className="self-start chip bg-page text-muted max-md:!text-xs">{due.nextDate ? `מ-${fmtDate(due.nextDate).slice(0, 5)} · ${due.reason}` : 'ממתין'}</span>;
}
