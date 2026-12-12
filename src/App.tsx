import React, { useCallback, useEffect, useState } from 'react';
import {
  Cpu,
  FileCode2,
  Layers,
  Menu,
  Network,
  Server,
  ShieldCheck,
  X,
} from 'lucide-react';
import { DualSwarmSynthView } from './components/DualSwarmSynthView';
import { EditableLayerStudio } from './components/EditableLayerStudio';
import { IngestionPreflightView } from './components/IngestionPreflightView';
import { OverviewMeshView } from './components/OverviewMeshView';
import { VmHardeningView } from './components/VmHardeningView';
import type {
  ArtifactKind,
  IngestedArtifact,
  MeshNode,
  ProvisionFile,
  VmHardeningConfig,
} from './types/gas';

type WorkspaceTab = 'overview' | 'ingestion' | 'vm' | 'swarm' | 'layers';

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview & Mesh', icon: Network },
  { id: 'ingestion', label: 'Ingestion & Pre-Flight', icon: FileCode2 },
  { id: 'vm', label: 'VM Host & Zero-Trust', icon: Server },
  { id: 'swarm', label: 'Neurosymbolic Swarm', icon: Cpu },
  { id: 'layers', label: 'Editable Layer Studio', icon: Layers },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [artifacts, setArtifacts] = useState<IngestedArtifact[]>([]);
  const [nodes, setNodes] = useState<MeshNode[]>([]);
  const [vmConfig, setVmConfig] = useState<VmHardeningConfig | null>(null);
  const [provisionFiles, setProvisionFiles] = useState<ProvisionFile[]>([]);

  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null);
  const [previewArtifact, setPreviewArtifact] = useState<IngestedArtifact | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchInitialState = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error(`Server responded with ${res.status}`);
      const data = await res.json();
      setArtifacts(data.artifacts ?? []);
      setNodes(data.nodes ?? []);
      setVmConfig(data.vmConfig ?? null);
      setProvisionFiles(data.provisionFiles ?? []);
      if (data.artifacts?.length && !selectedArtifactId) {
        setSelectedArtifactId(data.artifacts[0].id);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load GAS Mesh Host state.');
    } finally {
      setLoading(false);
    }
  }, [selectedArtifactId]);

  useEffect(() => {
    fetchInitialState();
  }, [fetchInitialState]);

  const handleUpdateVmConfig = async (next: VmHardeningConfig) => {
    const res = await fetch('/api/vm/provision-bundle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update VM configuration.');
    setVmConfig(data.vmConfig);
    setProvisionFiles(data.provisionFiles);
  };

  const handleIngestArtifact = async (payload: {
    name: string;
    filename: string;
    source: string;
    kind?: ArtifactKind;
  }): Promise<IngestedArtifact> => {
    const res = await fetch('/api/pipeline/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Artifact ingestion failed.');
    setArtifacts((prev) => [data.artifact, ...prev]);
    setNodes(data.nodes);
    setSelectedArtifactId(data.artifact.id);
    return data.artifact;
  };

  const handleVerifyArtifact = async (payload: {
    id: string;
    filename: string;
    source: string;
    kind: ArtifactKind;
  }) => {
    const res = await fetch('/api/pipeline/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Verification failed.');
    const v = data.verified;
    setArtifacts((prev) =>
      prev.map((a) =>
        a.id === payload.id
          ? {
              ...a,
              source: payload.source,
              language: v.language,
              status: v.status,
              stages: v.stages,
              proof: v.proof,
              route: v.route,
              dependencies: v.dependencies,
              exports: v.exports,
              updatedAt: new Date().toISOString(),
            }
          : a,
      ),
    );
    setNodes(data.nodes);
  };

  const handleRepairArtifact = async (payload: {
    id: string;
    filename: string;
    source: string;
    language: IngestedArtifact['language'];
  }) => {
    const res = await fetch('/api/pipeline/repair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Auto-repair failed.');
    const v = data.verified;
    setArtifacts((prev) =>
      prev.map((a) =>
        a.id === payload.id
          ? {
              ...a,
              source: data.repairedCode,
              status: v.status,
              stages: v.stages,
              proof: v.proof,
              route: v.route,
              dependencies: v.dependencies,
              exports: v.exports,
              updatedAt: new Date().toISOString(),
            }
          : a,
      ),
    );
    setNodes(data.nodes);
    return { changelog: data.changelog as string };
  };

  const handleSynthesize = async (payload: {
    prompt: string;
    mode: 'app' | 'game' | 'cultivation';
    seed: number;
  }): Promise<IngestedArtifact> => {
    const res = await fetch('/api/swarm/synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'State-space synthesis failed.');
    setArtifacts((prev) => [data.artifact, ...prev]);
    setNodes(data.nodes);
    setSelectedArtifactId(data.artifact.id);
    return data.artifact;
  };

  const handleInspectArtifact = (artifactId: string) => {
    setSelectedArtifactId(artifactId);
    setActiveTab('ingestion');
  };

  const handleOpenPreview = (artifact: IngestedArtifact) => {
    setPreviewArtifact(artifact);
    setActiveTab('vm');
  };

  const activeNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="flex min-h-screen bg-[#F6F7F9] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[260px] shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-14 items-center border-b border-slate-200 px-6">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            GAS Mesh Host
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
          <div className="flex items-center gap-2 font-medium text-slate-700">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>Zero-Trust CSP Active</span>
          </div>
          <p className="mt-1 leading-relaxed text-[11px] text-slate-500">
            Neurosymbolic AST verification and HMAC capability gates enforced prior to mesh mounting.
          </p>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-50 flex w-64 flex-col border-r border-slate-200 bg-white">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
              <span className="font-display text-base font-bold text-slate-900">
                GAS Mesh Host
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-xs font-medium ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="truncate text-xs text-slate-500">
              <span>Generative Address System</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-medium text-slate-900">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('ingestion')}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Pre-Flight Gate
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('swarm')}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              Synthesize App
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-6">
          {loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[0, 1, 2, 3].map((k) => (
                  <div
                    key={k}
                    className="h-24 animate-pulse rounded-lg border border-slate-200 bg-white"
                  />
                ))}
              </div>
              <div className="h-72 animate-pulse rounded-lg border border-slate-200 bg-white" />
            </div>
          ) : loadError ? (
            <div className="rounded-lg border border-red-200 bg-white p-8 text-center">
              <p className="text-sm font-semibold text-red-700">{loadError}</p>
              <button
                type="button"
                onClick={fetchInitialState}
                className="mt-4 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                Retry Connection
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewMeshView
                  artifacts={artifacts}
                  nodes={nodes}
                  onInspectArtifact={handleInspectArtifact}
                  onOpenPreview={handleOpenPreview}
                  onGoToIngestion={() => setActiveTab('ingestion')}
                  onGoToSynth={() => setActiveTab('swarm')}
                />
              )}

              {activeTab === 'ingestion' && (
                <IngestionPreflightView
                  artifacts={artifacts}
                  selectedArtifactId={selectedArtifactId}
                  onSelectArtifact={setSelectedArtifactId}
                  onIngestArtifact={handleIngestArtifact}
                  onVerifyArtifact={handleVerifyArtifact}
                  onRepairArtifact={handleRepairArtifact}
                  onOpenPreview={handleOpenPreview}
                />
              )}

              {activeTab === 'vm' && vmConfig && (
                <VmHardeningView
                  vmConfig={vmConfig}
                  provisionFiles={provisionFiles}
                  artifacts={artifacts}
                  onUpdateConfig={handleUpdateVmConfig}
                  previewArtifact={previewArtifact}
                  onSelectPreviewArtifact={setPreviewArtifact}
                />
              )}

              {activeTab === 'swarm' && (
                <DualSwarmSynthView
                  artifacts={artifacts}
                  nodes={nodes}
                  onSynthesize={handleSynthesize}
                  onOpenPreview={handleOpenPreview}
                />
              )}

              {activeTab === 'layers' && (
                <EditableLayerStudio onIngestSvg={handleIngestArtifact} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
