'use client';

import { Check, Copy } from 'lucide-react';
import type { PriorityAction } from '@/lib/flop-rpc';
import { LinkedText } from './LinkedText';
import { FLOP_ISSUES_URL, prettifyUnits } from './helpers';

interface PriorityActionsPanelProps {
  actions?: PriorityAction[];
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  scope: string;
}

export function PriorityActionsPanel({
  actions,
  copiedId,
  onCopy,
  scope,
}: PriorityActionsPanelProps) {
  if (!actions || actions.length === 0) return null;

  return (
    <section className="panel priority-panel" aria-label="Priority actions">
      <div className="panel-head">
        <h2 className="panel-title">Priority Actions ({actions.length})</h2>
        <span className="panel-meta mono">Ranked by impact (P0 critical -&gt; P2 optimize)</span>
      </div>
      <div className="row-list">
        {actions.map((act, idx) => {
          const issueNum = act.issueRef?.replace(/^#/, '');
          const pClass =
            act.priority === 'P0'
              ? 'priority-p0'
              : act.priority === 'P1'
                ? 'priority-p1'
                : 'priority-p2';
          const copyKey = `pa-${scope}-${act.checkId}-${idx}`;
          return (
            <div key={`${act.checkId}-${idx}`} className="priority-row">
              <span className={`priority-badge mono ${pClass}`}>{act.priority}</span>
              <div className="row-main">
                <div className="row-head-line">
                  <div className="row-title-line">
                    <span className="row-title">{act.title}</span>
                    {issueNum && (
                      <a
                        href={`${FLOP_ISSUES_URL}${issueNum}`}
                        target="_blank"
                        rel="noreferrer"
                        className="row-ref mono"
                      >
                        {act.issueRef}
                      </a>
                    )}
                  </div>
                  <span className="row-val-chip mono">{prettifyUnits(act.impact)}</span>
                </div>
                <div className="row-desc">
                  <LinkedText text={act.action} />
                </div>
                {act.command && (
                  <div className="priority-cmd-row">
                    <code className="priority-cmd mono">{act.command}</code>
                    <button
                      type="button"
                      className="btn btn-xs"
                      onClick={() => onCopy(copyKey, act.command!)}
                    >
                      {copiedId === copyKey ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedId === copyKey ? 'Copied' : 'Copy Call'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
