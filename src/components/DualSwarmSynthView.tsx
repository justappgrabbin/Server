import React, { useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Cpu, GitMerge, Network, Play, ShieldAlert, Sparkles } from 'lucide-react';
import type { IngestedArtifact, MeshNode, SwarmCompositionProof } from '../types/gas';

interface DualSwarmSynthViewProps {
  artifacts: IngestedArtifact[];
  nodes: MeshNode[];
  onSynthesize: (payload: {
    prompt: string;
    mode: 'app' | 'game' | 'cultivation';
    seed: number;
  }) => Promise<IngestedArtifact>;
  onOpenPreview: (artifact: IngestedArtifact) => void;
}

const PRESET_PROMPTS: Array<{
  mode: 'app' | 'game' | 'cultivation';
  label: string;
  prompt: string;
}> = [
  {
    mode: 'cultivation',
    label: 'Focus Interval Cadence',
    prompt:
      'Build a minimalist deep-work timer with 25m focus / 5m recovery cycles, deterministic bell frequency synthesis via WebAudio, and session log counters.',
  },
  {
    mode: 'game',
    label: 'Hex Harmonic Path Puzzle',
    prompt:
      'Build a deterministic 4x4 logic signal routing puzzle where rotating tile conduits connects source to sink using a seeded board generator and move counter.',
  },
  {
    mode: 'app',
    label: 'State-Space Waveform Explorer',
    prompt:
      'Build an interactive harmonic wave interference visualizer with two frequency sliders, phase offset control, and real-time canvas rendering.',
  },
];

export const DualSwarmSynthView: React.FC<DualSwarmSynthViewProps> = ({
  artifacts,
  nodes,
  onSynthesize,
  onOpenPreview,
}) => {
  const [mode, setMode] = useState<'app' | 'game' | 'cultivation'>('game');
  const [seed, setSeed] = useState<number>(4207);
  const [prompt, setPrompt] = useState(PRESET_PROMPTS[1].prompt);
  const [synthesizing, setSynthesizing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestSynth, setLatestSynth] = useState<IngestedArtifact | null>(
    artifacts.find((a) => a.kind === 'game' || a.kind === 'cultivation') ?? null,
  );
  const [activeSwarmFocus, setActiveSwarmFocus] = useState<'both' | 'form' | 'function'>('both');
  const [composeSourceId, setComposeSourceId] = useState<string>(artifacts[2]?.id || artifacts[0]?.id || '');
  const [composeTargetId, setComposeTargetId] = useState<string>(artifacts[0]?.id || '');
  const [compositionProof, setCompositionProof] = useState<SwarmCompositionProof | null>(null);
  const [composing, setComposing] = useState(false);

  const handleRunCompositionProof = async () => {
    if (!composeSourceId || !composeTargetId) return;
    setComposing(true);
    try {
      const res = await fetch('/api/swarm/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId: composeSourceId, targetId: composeTargetId }),
      });
      const data = await res.json();
      if (res.ok && data.composition) {
        setCompositionProof(data.composition);
      }
    } finally {
      setComposing(false);
    }
  };

  // Compute relational particle swarm edges based on shared domain / exports / dependencies
  const swarmEdges = useMemo(() => {
    const edges: Array<{ from: IngestedArtifact; to: IngestedArtifact; affinity: number; reason: string }> = [];
    for (let i = 0; i < artifacts.length; i++) {
      for (let j = i + 1; j < artifacts.length; j++) {
        const a = artifacts[i];
        const b = artifacts[j];
        let affinity = 0.25;
        let reason = 'Shared GAS ontology namespace';
        if (a.route.domain === b.route.domain) {
          affinity += 0.35;
          reason = `Co-domain (${a.route.domain})`;
        }
        if (a.dependencies.some((d) => b.filename.includes(d)) || (a.exports.length > 0 && b.exports.length > 0)) {
          affinity += 0.25;
          reason = 'Behavioral export/interface alignment';
        }
        edges.push({ from: a, to: b, affinity: Number(affinity.toFixed(2)), reason });
      }
    }
    return edges.slice(0, 8);
  }, [artifacts]);

  const handleSynthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setSynthesizing(true);
    setErrorMsg(null);
    try {
      const created = await onSynthesize({ prompt, mode, seed });
      setLatestSynth(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Synthesis failed.');
    } finally {
      setSynthesizing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Dual-Swarm Architecture Explorer */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              01. Dual-Swarm Runtime Architecture
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Interface Mesh Swarm (Form) morphs mounted UI surfaces; Relational Particle Swarm (Function) links behavioral dependencies.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-0.5">
            {(['both', 'form', 'function'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveSwarmFocus(tab)}
                className={`rounded px-3 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                  activeSwarmFocus === tab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'both' ? 'Dual Swarm' : tab === 'form' ? 'Form Mesh' : 'Function Swarm'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          {/* Form Swarm Column */}
          {(activeSwarmFocus === 'both' || activeSwarmFocus === 'form') && (
            <div className={`p-6 ${activeSwarmFocus === 'both' ? 'lg:col-span-6' : 'lg:col-span-12'}`}>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <Network className="h-4 w-4 text-blue-600" />
                <span>Interface Mesh Swarm (Form Layer)</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Routes UI surfaces, layered vectors, and state-space shells to isolated frontend nodes.
              </p>

              <div className="mt-4 space-y-3">
                {nodes
                  .filter((n) => n.swarm === 'form' || n.swarm === 'infra')
                  .map((node) => {
                    const mounted = artifacts.filter((a) => node.mountedArtifactIds.includes(a.id));
                    return (
                      <div key={node.id} className="rounded-md border border-slate-200 bg-slate-50/70 p-4">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-slate-900">{node.hostname}</span>
                          <span className="font-mono text-slate-500 tabular-nums">{node.privateIp}</span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {mounted.length === 0 ? (
                            <span className="text-xs text-slate-400">No active mounts</span>
                          ) : (
                            mounted.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => onOpenPreview(m)}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-700 hover:border-blue-300 hover:text-blue-700"
                              >
                                <span>{m.filename}</span>
                                <ArrowUpRight className="h-3 w-3" />
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Function Swarm Column */}
          {(activeSwarmFocus === 'both' || activeSwarmFocus === 'function') && (
            <div className={`p-6 ${activeSwarmFocus === 'both' ? 'lg:col-span-6' : 'lg:col-span-12'}`}>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <Cpu className="h-4 w-4 text-teal-600" />
                <span>Relational Particle Swarm (Function Layer)</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Emergent behavioral affinity edges computed from exports, dependencies, and ontological class.
              </p>

              <div className="mt-4 divide-y divide-slate-200 rounded-md border border-slate-200">
                {swarmEdges.map((edge, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-mono text-slate-800">
                        {edge.from.filename} → {edge.to.filename}
                      </div>
                      <div className="text-[11px] text-slate-500">{edge.reason}</div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums shrink-0">
                      {edge.affinity.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Neurosymbolic Swarm Composition Prover */}
        <div className="border-t border-slate-200 bg-slate-50/60 px-6 py-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <GitMerge className="h-4 w-4 text-blue-600" />
                <span>Neurosymbolic Swarm Composition Prover</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Verify symbolic compatibility and behavioral bridge rules between any two mesh components before pipeline assembly.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={composeSourceId}
                onChange={(e) => setComposeSourceId(e.target.value)}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {artifacts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.filename} ({a.route.domain})
                  </option>
                ))}
              </select>
              <span className="font-mono text-xs text-slate-400">→</span>
              <select
                value={composeTargetId}
                onChange={(e) => setComposeTargetId(e.target.value)}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {artifacts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.filename} ({a.route.domain})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleRunCompositionProof}
                disabled={composing}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {composing ? 'Proving...' : 'Prove Composition'}
              </button>
            </div>
          </div>

          {compositionProof && (
            <div className="mt-4 rounded-md border border-slate-200 bg-white p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 font-semibold">
                  {compositionProof.composable ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span className="text-emerald-700">COMPOSITION PROVEN</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-4 w-4 text-red-600" />
                      <span className="text-red-700">COMPOSITION REFUTED</span>
                    </>
                  )}
                </div>
                <span className="font-mono text-slate-600 tabular-nums">
                  Affinity: {compositionProof.affinityScore.toFixed(2)}
                </span>
              </div>
              <div className="mt-2 rounded bg-slate-900 px-3 py-2 font-mono text-[11px] text-slate-200 break-all">
                {compositionProof.symbolicBridgeRule}
              </div>
              <p className="mt-2 text-slate-600">{compositionProof.neuralSynthesisNote}</p>
            </div>
          )}
        </div>
      </section>

      {/* Generative State-Space Synthesizer */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <form
          onSubmit={handleSynthSubmit}
          className="rounded-lg border border-slate-200 bg-white p-6 xl:col-span-5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                02. Generative State-Space Synthesizer
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Assemble deterministic web apps, games, and self-cultivation tools verified before mounting.
              </p>
            </div>
            <Sparkles className="h-4 w-4 text-blue-600" />
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <span className="text-xs font-medium text-slate-700">Synthesis Mode</span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-md border border-slate-200 bg-slate-50 p-1">
                {(
                  [
                    { id: 'app', label: 'Web App' },
                    { id: 'game', label: 'Game' },
                    { id: 'cultivation', label: 'Cultivation' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={`rounded py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      mode === item.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Deterministic Seed (Mulberry32)</span>
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value) || 4207)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </label>

            <div>
              <span className="text-xs font-medium text-slate-700">Presets</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {PRESET_PROMPTS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setMode(p.mode);
                      setPrompt(p.prompt);
                    }}
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">State-Space Specification</span>
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </label>

            {errorMsg && (
              <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={synthesizing}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>
                {synthesizing
                  ? 'Synthesizing & Running Pre-Flight...'
                  : 'Synthesize, Verify & Mount'}
              </span>
            </button>
          </div>
        </form>

        {/* Live Synthesized Artifact Sandbox */}
        <div className="flex flex-col rounded-lg border border-slate-200 bg-white xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                {latestSynth ? latestSynth.name : 'Synthesized Runtime Viewport'}
              </h3>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                {latestSynth
                  ? `${latestSynth.route.gasAddress} · Trust ${latestSynth.route.trustScore}/100`
                  : 'Generate a state-space module to mount it inside the CSP sandbox.'}
              </p>
            </div>
            {latestSynth && (
              <button
                type="button"
                onClick={() => onOpenPreview(latestSynth)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <span>Open in VM Host</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex-1 bg-slate-100 p-4">
            {latestSynth && latestSynth.status !== 'failed' ? (
              <iframe
                key={latestSynth.id + latestSynth.route.contentHash}
                title={latestSynth.name}
                src={`/api/sandbox/preview/${encodeURIComponent(latestSynth.id)}?token=${encodeURIComponent(latestSynth.route.capabilityToken)}`}
                sandbox="allow-scripts"
                className="h-[440px] w-full rounded-md border border-slate-300 bg-white"
              />
            ) : (
              <div className="flex h-[440px] items-center justify-center rounded-md border border-dashed border-slate-300 bg-white text-xs text-slate-500">
                {latestSynth?.status === 'failed'
                  ? 'Synthesized artifact was quarantined by pre-flight check. Inspect in Pre-Flight tab.'
                  : 'Select or synthesize an artifact to run inside the isolated sandbox.'}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
