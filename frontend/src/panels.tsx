import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileText,
  ChartNoAxesColumn,
  Calculator,
  ChevronDown,
} from 'lucide-react';
import {
  charts,
  groups,
  ranges,
  steps,
  type WorkspaceState,
} from '@stateflow/statesync-sdk';
import { capturePaused, update, useSession } from './session';

export const stepLabels = [
  'Details',
  'Draft',
  'Analysis',
  'Review',
  'Complete',
];

export function Editor({ onOpen }: { onOpen?: () => void }) {
  const { state, status } = useSession();
  const opening = capturePaused(status);

  function capture(element: HTMLTextAreaElement, draft?: string) {
    const previous = useSession.getState().state.editor;
    const scrollRange = element.scrollHeight - element.clientHeight;
    const editor = {
      ...previous,
      start: element.selectionStart,
      end: element.selectionEnd,
      direction: element.selectionDirection ?? 'none',
      scroll: element.scrollTop,
      scrollProgress: scrollRange > 0 ? element.scrollTop / scrollRange : 0,
    };
    if (
      draft === undefined &&
      Object.keys(editor).every(
        (key) =>
          editor[key as keyof typeof editor] ===
          previous[key as keyof typeof editor],
      )
    )
      return;
    update(draft === undefined ? { editor } : { draft, editor });
  }

  return (
    <section className="panel" data-workspace-region="working-draft">
      <div className="panel-heading">
        <span className="feature-icon lavender">
          <FileText size={19} />
        </span>
        <div>
          <h2>Working draft</h2>
          <p>{state.title || 'Untitled report'}</p>
        </div>
        {onOpen && (
          <button className="quiet push" onClick={onOpen}>
            Open editor <ArrowRight size={15} />
          </button>
        )}
      </div>
      <div className="panel-body">
        <textarea
          data-workspace-control="draft-content"
          aria-label="Working draft"
          className={onOpen ? 'draft' : 'draft expanded'}
          placeholder="Start writing your report here…"
          readOnly={opening}
          value={state.draft}
          onChange={(e) => capture(e.currentTarget, e.currentTarget.value)}
          onSelect={(e) => capture(e.currentTarget)}
          onScroll={(e) => capture(e.currentTarget)}
        />
        <div className="draft-meta">
          <span>Plain text</span>
          <span>
            {state.draft.trim() ? state.draft.trim().split(/\s+/).length : 0}{' '}
            words
          </span>
        </div>
      </div>
    </section>
  );
}

export function Workflow({ compact = false }: { compact?: boolean }) {
  const { state, status } = useSession();
  const index = steps.indexOf(state.step);
  const [validation, setValidation] = useState('');
  const move = (step: WorkspaceState['step']) => {
    setValidation('');
    update({ step });
  };
  const next = () => {
    if (index === 0 && !state.title.trim()) {
      setValidation('Enter a report title to continue.');
      return;
    }
    if ((index === 1 || index === 3) && !state.draft.trim()) {
      setValidation('Add text to your working draft to continue.');
      return;
    }
    if (index === 3 && !state.title.trim()) {
      setValidation('Add a report title in Details to finish.');
      return;
    }
    move(steps[index + 1]);
  };

  return (
    <section className="panel" data-workspace-region="report-workflow">
      <div className="panel-heading">
        <span className="feature-icon mint">
          <Check size={20} />
        </span>
        <div>
          <h2>Report workflow</h2>
          <p>
            Step {index + 1} of {steps.length} · {stepLabels[index]}
          </p>
        </div>
        {compact && (
          <button
            className="quiet push"
            onClick={() => update({ view: 'Report' })}
          >
            Open report <ArrowRight size={15} />
          </button>
        )}
      </div>
      <div className="panel-body">
        <ol className="stepper" aria-label="Report stages">
          {steps.map((entry, position) => (
            <li
              key={entry}
              className={
                position === index ? 'current' : position < index ? 'past' : ''
              }
            >
              <button
                aria-current={index === position ? 'step' : undefined}
                disabled={
                  capturePaused(status) ||
                  (entry === 'complete' && state.step !== 'complete')
                }
                onClick={() =>
                  compact
                    ? update({ view: 'Report', step: entry })
                    : move(entry)
                }
              >
                <span>
                  {position < index ? (
                    <Check size={14} />
                  ) : (
                    '0' + (position + 1)
                  )}
                </span>
                {stepLabels[position]}
              </button>
            </li>
          ))}
        </ol>
        {!compact && (
          <div className="workflow-content">
            {state.step === 'details' && (
              <div className="field-stack">
                <label>
                  Report title
                  <input
                    data-workspace-control="report-title"
                    value={state.title}
                    onChange={(e) => update({ title: e.target.value })}
                    placeholder="e.g. Weekly operations review"
                  />
                </label>
                <label>
                  Prepared by
                  <input
                    data-workspace-control="report-owner"
                    value={state.owner}
                    onChange={(e) => update({ owner: e.target.value })}
                    placeholder="Name or team"
                  />
                </label>
              </div>
            )}
            {state.step === 'draft' && <Editor />}
            {state.step === 'analysis' && (
              <div className="field-stack">
                <label>
                  Analysis notes
                  <textarea
                    data-workspace-control="report-notes"
                    value={state.notes}
                    onChange={(e) => update({ notes: e.target.value })}
                    placeholder="Record findings for your report…"
                  />
                </label>
                <button
                  className="secondary self-start"
                  onClick={() => update({ view: 'Analytics' })}
                >
                  Explore analytics <ArrowRight size={15} />
                </button>
              </div>
            )}
            {(state.step === 'review' || state.step === 'complete') && (
              <article className="report-preview">
                <h3>{state.title || 'Untitled report'}</h3>
                {state.owner && (
                  <p className="muted">Prepared by {state.owner}</p>
                )}
                <p>{state.draft || 'Your draft is empty.'}</p>
                {state.notes && (
                  <>
                    <h4>Analysis notes</h4>
                    <p>{state.notes}</p>
                  </>
                )}
              </article>
            )}
            {validation && (
              <p className="notice" role="alert">
                {validation}
              </p>
            )}
            <div className="workflow-actions">
              {index > 0 && (
                <button
                  className="secondary"
                  onClick={() => move(steps[index - 1])}
                >
                  <ArrowLeft size={15} /> Back
                </button>
              )}
              {index < steps.length - 1 ? (
                <button
                  className="primary push"
                  disabled={capturePaused(status)}
                  onClick={next}
                >
                  {index === 3 ? 'Finish report' : 'Continue'}{' '}
                  <ArrowRight size={16} />
                </button>
              ) : (
                <button
                  className="primary push"
                  onClick={() => {
                    const file = new Blob(
                      [
                        [
                          state.title,
                          state.owner && 'Prepared by ' + state.owner,
                          state.draft,
                          state.notes && 'Analysis notes\n' + state.notes,
                        ]
                          .filter(Boolean)
                          .join('\n\n'),
                      ],
                      { type: 'text/plain' },
                    );
                    const url = URL.createObjectURL(file);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = 'stateflow-report.txt';
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                >
                  Download report
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

const exampleDays = [
  ['Mon', 13, 9, 7, 5],
  ['Tue', 16, 12, 10, 7],
  ['Wed', 12, 11, 9, 8],
  ['Thu', 20, 12, 15, 7],
  ['Fri', 17, 14, 13, 12],
  ['Sat', 10, 6, 8, 5],
  ['Sun', 11, 8, 7, 5],
  ['Mon', 14, 10, 8, 6],
  ['Tue', 16, 14, 12, 10],
  ['Wed', 13, 8, 9, 6],
  ['Thu', 19, 15, 13, 12],
  ['Fri', 23, 18, 18, 14],
  ['Sat', 11, 8, 8, 6],
  ['Sun', 15, 13, 11, 9],
] as const;

export function Analytics() {
  const { state } = useSession();
  const days = exampleDays.slice(state.range === 'Last 7 days' ? -7 : -14);
  const rows = days.map(
    ([day, research, ops, completedResearch, completedOps]) => {
      const active =
        state.group === 'Research'
          ? research
          : state.group === 'Operations'
            ? ops
            : research + ops;
      const completed =
        state.group === 'Research'
          ? completedResearch
          : state.group === 'Operations'
            ? completedOps
            : completedResearch + completedOps;
      return {
        day,
        value:
          state.chart === 'Activity'
            ? active
            : Math.round((100 * completed) / active),
      };
    },
  );
  const max = state.chart === 'Activity' ? 45 : 100;
  const unit = state.chart === 'Activity' ? ' tasks' : '%';
  return (
    <section
      className="panel analytics"
      data-workspace-region="analytics-chart"
    >
      <div className="panel-heading">
        <span className="feature-icon lavender">
          <ChartNoAxesColumn size={19} />
        </span>
        <div>
          <h2>Analytics</h2>
          <p>Sample report data</p>
        </div>
      </div>
      <div className="panel-body">
        <div className="chart-controls">
          <div className="segmented" aria-label="Chart">
            {charts.map((chart) => (
              <button
                key={chart}
                aria-pressed={state.chart === chart}
                onClick={() => update({ chart })}
              >
                {chart}
              </button>
            ))}
          </div>
          <label className="select-box">
            <span className="sr-only">Team</span>
            <select
              data-workspace-control="chart-team"
              value={state.group}
              onChange={(e) =>
                update({ group: e.target.value as WorkspaceState['group'] })
              }
            >
              {groups.map((group) => (
                <option key={group}>{group}</option>
              ))}
            </select>
            <ChevronDown size={13} />
          </label>
          <label className="select-box">
            <span className="sr-only">Date range</span>
            <select
              data-workspace-control="chart-range"
              value={state.range}
              onChange={(e) =>
                update({ range: e.target.value as WorkspaceState['range'] })
              }
            >
              {ranges.map((range) => (
                <option key={range}>{range}</option>
              ))}
            </select>
            <ChevronDown size={13} />
          </label>
        </div>
        <ol className="chart" aria-label={state.chart + ' by day'}>
          {rows.map(({ day, value }, index) => (
            <li key={index} title={day + ' · ' + value + unit}>
              <span className="sr-only">
                {day} {value}
                {unit}
              </span>
              <div className="bar-track" aria-hidden="true">
                <div
                  className="bar"
                  style={{ height: (value / max) * 100 + '%' }}
                />
              </div>
              <span aria-hidden="true" className="chart-day">
                {rows.length === 14 && index % 2 !== 0 ? ' ' : day}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function ScratchCalculator() {
  const { state } = useSession();
  const { left, operator, right } = state.calculator;
  const a = Number(left);
  const b = Number(right);
  const results = { '+': a + b, '-': a - b, '×': a * b, '÷': a / b };
  const result =
    left === '' || right === ''
      ? '—'
      : operator === '÷' && b === 0
        ? 'Cannot divide by zero'
        : Number.isFinite(results[operator])
          ? new Intl.NumberFormat(undefined, {
              maximumSignificantDigits: 12,
            }).format(results[operator])
          : 'Out of range';
  return (
    <section className="panel" data-workspace-region="scratch-calculator">
      <div className="panel-heading">
        <span className="feature-icon amber">
          <Calculator size={18} />
        </span>
        <div>
          <h2>Calculator</h2>
          <p>Scratch calculation</p>
        </div>
        <button
          className="quiet push"
          onClick={() =>
            update({ calculator: { left: '', right: '', operator: '+' } })
          }
        >
          Clear
        </button>
      </div>
      <div className="panel-body">
        <div className="calculator-inputs">
          <input
            type="number"
            step="any"
            data-workspace-control="calculator-left"
            aria-label="First number"
            value={left}
            onChange={(e) =>
              update({
                calculator: { ...state.calculator, left: e.target.value },
              })
            }
          />
          <select
            data-workspace-control="calculator-operator"
            aria-label="Operator"
            value={operator}
            onChange={(e) =>
              update({
                calculator: {
                  ...state.calculator,
                  operator: e.target
                    .value as WorkspaceState['calculator']['operator'],
                },
              })
            }
          >
            {['+', '-', '×', '÷'].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <input
            type="number"
            step="any"
            data-workspace-control="calculator-right"
            aria-label="Second number"
            value={right}
            onChange={(e) =>
              update({
                calculator: { ...state.calculator, right: e.target.value },
              })
            }
          />
        </div>
        <div className="calculation">
          <span>Result</span>
          <output>{result}</output>
        </div>
      </div>
    </section>
  );
}
