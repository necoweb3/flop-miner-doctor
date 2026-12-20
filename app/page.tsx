import { Suspense } from 'react';
import { DiagnosticConsole } from '@/components/DiagnosticConsole';

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="container">
          <div className="panel panel-pad mono" style={{ color: 'var(--text-secondary)' }}>
            Loading FLOP miner diagnostics...
          </div>
        </main>
      }
    >
      <DiagnosticConsole />
    </Suspense>
  );
}
