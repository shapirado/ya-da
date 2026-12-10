import Link from 'next/link';
import { WhatsAppIcon } from './ui';

/** The green WhatsApp button: opens the reminders page on this family's combined message. */
export function RemindButton({ payerId, name, title = 'אכין הודעה מרוכזת' }: { payerId: string; name: string; title?: string }) {
  return (
    <Link href={`/reminders?p=${encodeURIComponent(payerId)}`} aria-label={`תזכורת למשפחה של ${name}`} title={title}
      className="w-11 h-11 flex-none rounded-xl bg-ok-soft text-wa flex items-center justify-center">
      <WhatsAppIcon size={20} />
    </Link>
  );
}
