import { PageHeader } from '@/components/ui';
import { TreatmentScanner } from '@/components/TreatmentScanner';

export default function TreatmentsPage() {
  return (
    <>
      <PageHeader title="טיפולים" sub={<span className="hidden md:inline">צילום תשלום (ואיש קשר) → לקוח/ה וחשבונית ב-Morning</span>} />
      <TreatmentScanner />
    </>
  );
}
