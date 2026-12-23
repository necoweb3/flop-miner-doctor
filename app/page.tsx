import { Suspense } from 'react';
import { DiagnosticConsole } from '@/components/DiagnosticConsole';

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="workspace">
          <div className="panel panel-body mono" style={{ color: 'var(--text-2)' }}>
            Loading…
          </div>
        </main>
      }
    >
      <DiagnosticConsole />
    </Suspense>
  );
}
