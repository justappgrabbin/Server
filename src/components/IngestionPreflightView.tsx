import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Code2,
  FileUp,
  Play,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type {
  ArtifactKind,
  IngestedArtifact,
  PreFlightStageResult,
} from '../types/gas';

interface IngestionPreflightViewProps {
  artifacts: IngestedArtifact[];
  selectedArtifactId: string | null;
  onSelectArtifact: (id: string) => void;
  onIngestArtifact: (payload: {
    name: string;
    filename: string;
    source: string;
    kind?: ArtifactKind;
  }) => Promise<IngestedArtifact>;
  onVerifyArtifact: (payload: {
    id: string;
    filename: string;
    source: string;
    kind: ArtifactKind;
  }) => Promise<void>;
  onRepairArtifact: (payload: {
    id: string;
    filename: string;
    source: string;
    language: IngestedArtifact['language'];
  }) => Promise<{ changelog: string }>;
  onOpenPreview: (artifact: IngestedArtifact) => void;
}

const TESTING_PROTOCOL = [
  {
    step: '01. Static Type & AST Compilation Gate',
    command: 'npx tsc --noEmit && npx esbuild entry.tsx --bundle --format=esm --outdir=/tmp/gas-check',
    rationale:
      'Catches syntax errors, unresolved imports, and broken JSX/TS types before any file enters the mesh.',
  },
  {
    step: '02. Zero-Trust Capability & Boundary Scan',
    command: 'gas-audit --deny eval,Function,document.cookie,window.top,child_process',
    rationale:
      'Blocks host-escape primitives, dynamic code execution, and unauthorized host OS references.',
  },
  {
    step: '03. Ephemeral CSP Sandbox Smoke Test',
    command: 'podman run --rm --read-only --network=none --cap-drop=ALL gas-sandbox-check',
    rationale:
      'Boots the artifact inside a read-only, network-disabled container with strict CSP headers to confirm zero runtime exceptions.',
  },
  {
    step: '04. Deterministic State-Space Assertion',
    command: 'gas-replay --seed 4207 --verify-idempotent',
    rationale:
      'Verifies seeded PRNG state transitions produce identical outputs across replay passes with no unbounded loops.',
  },
  {
    step: '05. Ontological Content Hash & Signing',
    command: 'sha256sum dist/* && gas-sign --route gas://<domain>/<class>/<hash8>',
    rationale:
      'Locks the verified artifact to an immutable content-addressed ontological route and mints an HMAC capability token.',
  },
];

export const IngestionPreflightView: React.FC<IngestionPreflightViewProps> = ({
  artifacts,
  selectedArtifactId,
  onSelectArtifact,
  onIngestArtifact,
  onVerifyArtifact,
  onRepairArtifact,
  onOpenPreview,
}) => {
  const selected =
    artifacts.find((a) => a.id === selectedArtifactId) ?? artifacts[0] ?? null;

  const [editorSource, setEditorSource] = useState(selected?.source ?? '');
  const [newFilename, setNewFilename] = useState('');
  const [newSource, setNewSource] = useState('');
  const [newKind, setNewKind] = useState<ArtifactKind>('component');
  const [showIngestForm, setShowIngestForm] = useState(false);

  const [busyAction, setBusyAction] = useState<'verify' | 'repair' | 'ingest' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (selected) {
      setEditorSource(selected.source);
      setFeedback(null);
    }
  }, [selected?.id, selected?.source]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setNewFilename(file.name);
    setNewSource(text);
    setShowIngestForm(true);
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFilename.trim() || !newSource.trim()) return;
    setBusyAction('ingest');
    setFeedback(null);
    try {
      const created = await onIngestArtifact({
        name: newFilename.replace(/\.[^.]+$/, ''),
        filename: newFilename.trim(),
        source: newSource,
        kind: newKind,
      });
      onSelectArtifact(created.id);
      setShowIngestForm(false);
      setNewFilename('');
      setNewSource('');
      setFeedback({
        type: created.status === 'failed' ? 'err' : 'ok',
        text:
          created.status === 'failed'
            ? `Ingested ${created.filename} into quarantine: compiler/security checks flagged errors.`
            : `Ingested and routed ${created.filename} to ${created.route.gasAddress}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Ingestion failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunVerify = async () => {
    if (!selected) return;
    setBusyAction('verify');
    setFeedback(null);
    try {
      await onVerifyArtifact({
        id: selected.id,
        filename: selected.filename,
        source: editorSource,
        kind: selected.kind,
      });
      setFeedback({ type: 'ok', text: 'Pre-flight verification completed against current buffer.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Verification failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunRepair = async () => {
    if (!selected) return;
    setBusyAction('repair');
    setFeedback(null);
    try {
      const res = await onRepairArtifact({
        id: selected.id,
        filename: selected.filename,
        source: editorSource,
        language: selected.language,
      });
      setFeedback({ type: 'ok', text: res.changelog });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'AI repair failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const renderStageIcon = (status: PreFlightStageResult['status']) => {
    if (status === 'pass') return <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />;
    if (status === 'warn') return <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />;
    return <ShieldAlert className="h-4 w-4 text-red-600 shrink-0" />;
  };

  const hasIssues =
    selected?.stages.some((s) => s.status === 'fail' || s.diagnostics.length > 0) ?? false;

  return (
    <div className="space-y-6">
      {/* Top Ingestion Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-6 py-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            01. Autonomous File Ingestion & Pre-Flight Gate
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Ingest source files, run esbuild AST compilation + zero-trust security scans, and repair errors before mesh routing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0">
            <FileUp className="h-3.5 w-3.5" />
            <span>Upload File</span>
            <input
              type="file"
              accept=".ts,.tsx,.js,.jsx,.html,.css,.svg,.json,.md"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowIngestForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>{showIngestForm ? 'Close New File' : 'Paste New Code'}</span>
          </button>
        </div>
      </div>

      {showIngestForm && (
        <form
          onSubmit={handleIngestSubmit}
          className="rounded-lg border border-slate-200 bg-white p-6 space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Filename (determines compiler loader)</span>
              <input
                type="text"
                required
                placeholder="e.g. swarm-widget.tsx or habit-tracker.html"
                value={newFilename}
                onChange={(e) => setNewFilename(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Artifact Kind</span>
              <select
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as ArtifactKind)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                <option value="component">UI / Logic Component</option>
                <option value="app">Interactive Web App</option>
                <option value="game">Deterministic Game</option>
                <option value="cultivation">Self-Cultivation Tool</option>
                <option value="asset">Asset / SVG</option>
                <option value="document">Spec / Document</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Source Code</span>
            <textarea
              rows={8}
              required
              placeholder="Paste TSX, TypeScript, HTML, CSS, or SVG source..."
              value={newSource}
              onChange={(e) => setNewSource(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 bg-slate-900 p-3 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowIngestForm(false)}
              className="rounded-md border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyAction === 'ingest'}
              className="rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {busyAction === 'ingest' ? 'Analyzing & Verifying...' : 'Ingest & Run Pre-Flight'}
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Main Split: Code Editor + 5-Stage Verification Diagnostics */}
      {selected && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Code Editor Panel */}
          <div className="flex flex-col rounded-lg border border-slate-200 bg-white xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <select
                  value={selected.id}
                  onChange={(e) => onSelectArtifact(e.target.value)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  {artifacts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.filename} ({a.status.toUpperCase()})
                    </option>
                  ))}
                </select>
                <span className="font-mono text-xs text-slate-500">
                  {selected.route.gasAddress}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunVerify}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{busyAction === 'verify' ? 'Compiling...' : 'Run Pre-Flight Check'}</span>
                </button>

                {hasIssues && (
                  <button
                    type="button"
                    onClick={handleRunRepair}
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    <span>{busyAction === 'repair' ? 'Repairing...' : 'Auto-Fix Errors'}</span>
                  </button>
                )}

                {selected.status !== 'failed' && (
                  <button
                    type="button"
                    onClick={() => onOpenPreview(selected)}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <span>Sandbox</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-2.5 text-xs text-slate-600">
              <span className="font-medium text-slate-800">Inferred Purpose: </span>
              {selected.purpose}
            </div>

            <textarea
              value={editorSource}
              onChange={(e) => setEditorSource(e.target.value)}
              spellCheck={false}
              rows={20}
              className="flex-1 resize-y bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100 focus:outline-none"
            />
          </div>

          {/* 5-Stage Verification Diagnostics */}
          <div className="rounded-lg border border-slate-200 bg-white p-6 xl:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  02. Verification Stages
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Trust Score:{' '}
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {selected.route.trustScore}/100
                  </span>{' '}
                  · Status: <span className="font-medium capitalize">{selected.status}</span>
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400">
                {selected.language.toUpperCase()}
              </span>
            </div>

            <div className="mt-4 divide-y divide-slate-200">
              {selected.stages.map((stage) => (
                <div key={stage.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {renderStageIcon(stage.status)}
                      <span className="text-xs font-semibold text-slate-900">{stage.name}</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {stage.durationMs}ms
                    </span>
                  </div>
                  <p className="mt-1 pl-6 text-xs text-slate-600">{stage.summary}</p>

                  {stage.diagnostics.length > 0 && (
                    <div className="mt-2 ml-6 space-y-1.5">
                      {stage.diagnostics.map((d, idx) => (
                        <div
                          key={idx}
                          className={`rounded border px-2.5 py-1.5 font-mono text-[11px] ${
                            d.severity === 'error'
                              ? 'border-red-200 bg-red-50 text-red-800'
                              : d.severity === 'warning'
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className="font-semibold">
                            {d.rule || d.severity.toUpperCase()}
                            {d.line ? ` · Line ${d.line}${d.column ? `:${d.column}` : ''}` : ''}
                          </div>
                          <div className="mt-0.5 font-sans text-xs">{d.message}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {selected.proof && (
              <div className="mt-5 border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    Neurosymbolic Proof Verdict
                  </span>
                  <span
                    className={`font-mono text-xs font-semibold ${
                      selected.proof.verdict === 'PROVEN'
                        ? 'text-emerald-700'
                        : selected.proof.verdict === 'PROVEN_WITH_WARNINGS'
                          ? 'text-amber-700'
                          : 'text-red-700'
                    }`}
                  >
                    {selected.proof.verdict}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  <span className="font-medium text-slate-800">Neural Inference: </span>
                  {selected.proof.neuralInference}
                </p>
                <div className="mt-2 rounded bg-slate-900 px-3 py-2 font-mono text-[11px] text-slate-200 break-all">
                  {selected.proof.symbolicRule}
                </div>
                <div className="mt-2.5 space-y-1.5">
                  {selected.proof.axioms.map((ax) => (
                    <div
                      key={ax.axiom}
                      className="flex items-start justify-between gap-2 text-[11px]"
                    >
                      <span className="font-mono text-slate-700">{ax.axiom}</span>
                      <span
                        className={`font-mono font-semibold shrink-0 ${
                          ax.satisfied ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {ax.satisfied ? 'TRUE' : 'FALSE'}
                      </span>
                    </div>
                  ))}
                </div>
                {selected.proof.counterexample && (
                  <div className="mt-2.5 rounded border border-red-200 bg-red-50 px-2.5 py-1.5 font-mono text-[11px] text-red-800">
                    Counterexample: {selected.proof.counterexample}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pre-Pipeline Testing Protocol Guide */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-200 pb-4">
          <h3 className="font-display text-base font-semibold text-slate-900">
            03. Pre-Pipeline Testing Protocol (Before Dispatch)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Recommended 5-gate testing sequence to guarantee ingested code compiles cleanly and obeys sandbox boundaries before mesh distribution.
          </p>
        </div>

        <div className="mt-4 divide-y divide-slate-200">
          {TESTING_PROTOCOL.map((item) => (
            <div
              key={item.step}
              className="grid grid-cols-1 gap-3 py-3.5 first:pt-0 last:pb-0 lg:grid-cols-12 lg:items-center"
            >
              <div className="lg:col-span-3">
                <div className="text-xs font-semibold text-slate-900">{item.step}</div>
              </div>
              <div className="lg:col-span-5">
                <code className="block overflow-x-auto rounded bg-slate-900 px-3 py-1.5 font-mono text-[11px] text-slate-100">
                  {item.command}
                </code>
              </div>
              <div className="text-xs text-slate-600 lg:col-span-4">{item.rationale}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
