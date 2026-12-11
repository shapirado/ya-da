import Link from 'next/link';
import { WhatsAppIcon } from './ui';

/** The green WhatsApp button: opens this family's combined message (the reminders page, or `href`, e.g. the dashboard view). */
export function RemindButton({ payerId, name, title = 'אכין הודעה מרוכזת', href }: { payerId: string; name: string; title?: string; href?: string }) {
  return (
    <Link href={href || `/reminders?p=${encodeURIComponent(payerId)}`} scroll={href ? false : undefined} aria-label={`תזכורת למשפחה של ${name}`} title={title}
      className="w-11 h-11 flex-none rounded-xl bg-ok-soft text-wa flex items-center justify-center">
      <WhatsAppIcon size={20} />
    </Link>
  );
}
