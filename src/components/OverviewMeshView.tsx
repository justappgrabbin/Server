import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Network,
  Search,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { IngestedArtifact, MeshNode, VerificationStatus } from '../types/gas';

interface OverviewMeshViewProps {
  artifacts: IngestedArtifact[];
  nodes: MeshNode[];
  onInspectArtifact: (artifactId: string) => void;
  onOpenPreview: (artifact: IngestedArtifact) => void;
  onGoToIngestion: () => void;
  onGoToSynth: () => void;
}

export const OverviewMeshView: React.FC<OverviewMeshViewProps> = ({
  artifacts,
  nodes,
  onInspectArtifact,
  onOpenPreview,
  onGoToIngestion,
  onGoToSynth,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | VerificationStatus>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('all');

  const stats = useMemo(() => {
    const verified = artifacts.filter((a) => a.status === 'verified').length;
    const quarantined = artifacts.filter((a) => a.status === 'quarantined').length;
    const failed = artifacts.filter((a) => a.status === 'failed').length;
    const avgTrust =
      artifacts.length > 0
        ? Math.round(artifacts.reduce((acc, a) => acc + a.route.trustScore, 0) / artifacts.length)
        : 0;
    return { total: artifacts.length, verified, quarantined, failed, avgTrust };
  }, [artifacts]);

  const filteredArtifacts = useMemo(() => {
    return artifacts.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (selectedNodeId !== 'all' && a.route.targetNodeId !== selectedNodeId) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          a.name.toLowerCase().includes(q) ||
          a.filename.toLowerCase().includes(q) ||
          a.route.gasAddress.toLowerCase().includes(q) ||
          a.purpose.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [artifacts, statusFilter, selectedNodeId, searchQuery]);

  const renderStatusIndicator = (status: VerificationStatus) => {
    if (status === 'verified') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>Verified</span>
        </span>
      );
    }
    if (status === 'quarantined') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Quarantined</span>
        </span>
      );
    }
    if (status === 'failed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          <span>Blocked</span>
        </span>
      );
    }
    return <span className="text-xs font-medium text-slate-500">Pending</span>;
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Mesh Nodes Active</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display text-2xl font-semibold text-slate-900 tabular-nums">
              {nodes.length}
            </span>
            <span className="font-mono text-xs text-slate-500">10.42.0.0/24</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Verified Artifacts</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display text-2xl font-semibold text-emerald-700 tabular-nums">
              {stats.verified} / {stats.total}
            </span>
            <span className="text-xs text-slate-500">Mounted on mesh</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Blocked / Quarantined</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display text-2xl font-semibold text-red-700 tabular-nums">
              {stats.failed + stats.quarantined}
            </span>
            <span className="text-xs text-slate-500">Pre-flight gated</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Mean Ontological Trust</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.avgTrust}/100
            </span>
            <span className="text-xs text-slate-500">SHA-256 signed</span>
          </div>
        </div>
      </div>

      {/* Mesh Node Topology Grid */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              01. Network Mesh Nodes
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Isolated Linux namespaces and container sandboxes hosting verified ontological routes.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoToIngestion}
              className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Ingest Artifact
            </button>
            <button
              type="button"
              onClick={onGoToSynth}
              className="rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              Synthesize App
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-2 md:divide-x md:divide-y-0 xl:grid-cols-4">
          {nodes.map((node) => {
            const isSelected = selectedNodeId === node.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedNodeId(isSelected ? 'all' : node.id)}
                className={`flex flex-col items-start justify-between p-5 text-left transition-colors ${
                  isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="w-full">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {node.id}
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {node.privateIp}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {node.swarm.toUpperCase()} swarm · {node.role}
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-600">{node.isolation}</p>
                </div>
                <div className="mt-4 flex w-full items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    {node.swarm === 'infra' ? (
                      <ShieldCheck className="h-3.5 w-3.5 text-slate-500" />
                    ) : node.swarm === 'form' ? (
                      <Network className="h-3.5 w-3.5 text-blue-600" />
                    ) : (
                      <Cpu className="h-3.5 w-3.5 text-teal-600" />
                    )}
                    <span className="tabular-nums">
                      {node.mountedArtifactIds.length} mounted
                    </span>
                  </span>
                  <span className="font-medium text-blue-600">
                    {isSelected ? 'Showing node' : 'Filter'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Ontological Artifact Registry */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              02. Ontological Routing Registry
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Every artifact must clear static compilation and zero-trust security gates before node mounting.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter gas:// address or file..."
                className="w-56 rounded-md border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-0.5">
              {(['all', 'verified', 'quarantined', 'failed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredArtifacts.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Terminal className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              No artifacts match the current filter.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Clear your search filter or ingest a new module into the pipeline.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Artifact</th>
                  <th className="px-4 py-3">Ontological Address</th>
                  <th className="px-4 py-3">Target Node</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3 text-right">Trust</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredArtifacts.map((art) => (
                  <tr key={art.id} className="transition-colors hover:bg-slate-50/80">
                    <td className="px-6 py-3.5 align-top">
                      <div className="font-medium text-slate-900">{art.name}</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        <span className="font-mono">{art.filename}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="capitalize">{art.kind}</span>
                      </div>
                      <p className="mt-1 max-w-md text-xs text-slate-600 line-clamp-1">
                        {art.purpose}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top font-mono text-xs text-slate-700">
                      <div>{art.route.gasAddress}</div>
                      <div className="mt-0.5 text-slate-400">
                        sha256:{art.route.contentHash.slice(0, 12)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top font-mono text-xs text-slate-600">
                      {art.status === 'failed' ? 'quarantine-hold' : art.route.targetNodeId}
                    </td>
                    <td className="px-4 py-3.5 align-top">{renderStatusIndicator(art.status)}</td>
                    <td className="px-4 py-3.5 align-top text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {art.route.trustScore}/100
                    </td>
                    <td className="px-6 py-3.5 align-top text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectArtifact(art.id)}
                          className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                        >
                          {art.status === 'failed' ? 'Inspect & Fix' : 'Pre-Flight'}
                        </button>
                        {art.status !== 'failed' && (
                          <button
                            type="button"
                            onClick={() => onOpenPreview(art)}
                            className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            <span>Sandbox</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
