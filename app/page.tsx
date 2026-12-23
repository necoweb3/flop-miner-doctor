import { Suspense } from 'react';
import { DiagnosticConsole } from '@/components/DiagnosticConsole';

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="shell">
          <div className="card card-pad mono" style={{ color: 'var(--text-secondary)' }}>
            Loading FLOP diagnostics…
          </div>
        </main>
      }
    >
      <DiagnosticConsole />
    </Suspense>
  );
}
