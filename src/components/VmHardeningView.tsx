import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Lock,
  RefreshCw,
  Server,
  Shield,
  Terminal,
} from 'lucide-react';
import type {
  IngestedArtifact,
  ProvisionFile,
  VmHardeningConfig,
} from '../types/gas';

interface VmHardeningViewProps {
  vmConfig: VmHardeningConfig;
  provisionFiles: ProvisionFile[];
  artifacts: IngestedArtifact[];
  onUpdateConfig: (next: VmHardeningConfig) => Promise<void>;
  previewArtifact: IngestedArtifact | null;
  onSelectPreviewArtifact: (art: IngestedArtifact) => void;
}

export const VmHardeningView: React.FC<VmHardeningViewProps> = ({
  vmConfig,
  provisionFiles,
  artifacts,
  onUpdateConfig,
  previewArtifact,
  onSelectPreviewArtifact,
}) => {
  const [draft, setDraft] = useState<VmHardeningConfig>(vmConfig);
  const [activeFileIdx, setActiveFileIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [copiedFilename, setCopiedFilename] = useState<string | null>(null);
  const [tamperTokenTest, setTamperTokenTest] = useState(false);

  const verifiedHtmlArtifacts = artifacts.filter((a) => a.status !== 'failed');
  const activePreview =
    previewArtifact && previewArtifact.status !== 'failed'
      ? previewArtifact
      : verifiedHtmlArtifacts[0] ?? null;

  const activeFile = provisionFiles[activeFileIdx] ?? provisionFiles[0];

  const handleApplyConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateConfig(draft);
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (file: ProvisionFile) => {
    await navigator.clipboard.writeText(file.content);
    setCopiedFilename(file.filename);
    setTimeout(() => setCopiedFilename(null), 1800);
  };

  const handleDownloadFile = (file: ProvisionFile) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewUrl = activePreview
    ? `/api/sandbox/preview/${encodeURIComponent(activePreview.id)}?token=${
        tamperTokenTest ? 'invalid-tampered-token' : encodeURIComponent(activePreview.route.capabilityToken)
      }`
    : '';

  return (
    <div className="space-y-6">
      {/* Top Grid: VM Hardening Controls + Provisioning Bundle */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <form
          onSubmit={handleApplyConfig}
          className="rounded-lg border border-slate-200 bg-white p-6 xl:col-span-5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                01. Linux VM Hardening Profile
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Key-only SSH, strict firewall ingress, and isolated build runner permissions.
              </p>
            </div>
            <Server className="h-4 w-4 text-slate-400" />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">VM Hostname</span>
              <input
                type="text"
                value={draft.hostname}
                onChange={(e) => setDraft({ ...draft, hostname: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">SSH Port (Key-Only)</span>
              <input
                type="number"
                value={draft.sshPort}
                onChange={(e) => setDraft({ ...draft, sshPort: Number(e.target.value) || 2222 })}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Admin User (SSH)</span>
              <input
                type="text"
                value={draft.adminUser}
                onChange={(e) => setDraft({ ...draft, adminUser: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Isolated Runner UID</span>
              <input
                type="text"
                value={draft.runnerUser}
                onChange={(e) => setDraft({ ...draft, runnerUser: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Private Mesh CIDR</span>
              <input
                type="text"
                value={draft.allowedCidr}
                onChange={(e) => setDraft({ ...draft, allowedCidr: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Reverse Proxy Port</span>
              <input
                type="number"
                value={draft.previewPort}
                onChange={(e) => setDraft({ ...draft, previewPort: Number(e.target.value) || 8443 })}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Firewall Engine</span>
              <select
                value={draft.firewallEngine}
                onChange={(e) =>
                  setDraft({ ...draft, firewallEngine: e.target.value as 'ufw' | 'nftables' })
                }
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                <option value="nftables">nftables (strict egress UID drop)</option>
                <option value="ufw">UFW (Ubuntu hardened ruleset)</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">Sandbox Container</span>
              <select
                value={draft.containerRuntime}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    containerRuntime: e.target.value as 'podman-rootless' | 'systemd-nspawn',
                  })
                }
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                <option value="podman-rootless">Podman Rootless Quadlet</option>
                <option value="systemd-nspawn">systemd-nspawn Ephemeral</option>
              </select>
            </label>
          </div>

          <div className="mt-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                Strict Content Security Policy (CSP)
              </span>
              <textarea
                rows={2}
                value={draft.cspPolicy}
                onChange={(e) => setDraft({ ...draft, cspPolicy: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          <label className="mt-4 flex items-center gap-2.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={draft.requireCapabilityToken}
              onChange={(e) =>
                setDraft({ ...draft, requireCapabilityToken: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Enforce HMAC-SHA256 capability token gate on preview routes</span>
          </label>

          <div className="mt-5 flex items-center justify-end border-t border-slate-200 pt-4">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${saving ? 'animate-spin' : ''}`} />
              <span>{saving ? 'Regenerating...' : 'Regenerate VM Bundle'}</span>
            </button>
          </div>
        </form>

        {/* Generated Provisioning Artifacts */}
        <div className="flex flex-col rounded-lg border border-slate-200 bg-white xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                02. Provisioning & Firewall Bundle
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Production Linux host configs generated directly from your hardening profile.
              </p>
            </div>
            {activeFile && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(activeFile)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copiedFilename === activeFile.filename ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedFilename === activeFile.filename ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadFile(activeFile)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download {activeFile.filename}</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 px-4 py-2">
            {provisionFiles.map((file, idx) => (
              <button
                key={file.filename}
                type="button"
                onClick={() => setActiveFileIdx(idx)}
                className={`rounded px-3 py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                  activeFileIdx === idx
                    ? 'bg-white font-semibold text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {file.filename}
              </button>
            ))}
          </div>

          {activeFile && (
            <div className="flex flex-1 flex-col p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>{activeFile.description}</span>
                <span className="font-mono text-slate-500">Target: {activeFile.path}</span>
              </div>
              <pre className="max-h-96 flex-1 overflow-auto rounded-md bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100">
                {activeFile.content}
              </pre>
            </div>
          )}
        </div>
      </div>

      {/* Live Zero-Trust Sandboxed Preview Host */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              03. Zero-Trust Sandboxed Front-End Host
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Live server endpoint enforcing strict CSP headers, isolated iframe sandbox (no same-origin access), and capability tokens.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={activePreview?.id ?? ''}
              onChange={(e) => {
                const found = verifiedHtmlArtifacts.find((a) => a.id === e.target.value);
                if (found) onSelectPreviewArtifact(found);
              }}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {verifiedHtmlArtifacts.map((art) => (
                <option key={art.id} value={art.id}>
                  {art.name} ({art.route.gasAddress})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setTamperTokenTest((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tamperTokenTest
                  ? 'border-red-300 bg-red-50 text-red-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{tamperTokenTest ? 'Testing Invalid Token (403)' : 'Simulate Invalid Token'}</span>
            </button>
          </div>
        </div>

        {activePreview ? (
          <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            <div className="space-y-4 p-6 lg:col-span-4">
              <div>
                <div className="text-xs font-medium text-slate-500">Ontological Address</div>
                <div className="mt-1 font-mono text-xs text-slate-900 break-all">
                  {activePreview.route.gasAddress}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Capability Gate Token (HMAC)</div>
                <div className="mt-1 font-mono text-xs text-slate-700 break-all">
                  {tamperTokenTest ? 'invalid-tampered-token (rejected)' : activePreview.route.capabilityToken}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Iframe Sandbox Policy</div>
                <div className="mt-1 font-mono text-xs text-slate-700">
                  sandbox=&quot;allow-scripts&quot; (no allow-same-origin, no allow-top-navigation)
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">HTTP Response Headers</div>
                <div className="mt-1 rounded bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-200 break-all">
                  Content-Security-Policy: {vmConfig.cspPolicy}
                  {'\n'}X-Content-Type-Options: nosniff
                  {'\n'}Referrer-Policy: no-referrer
                </div>
              </div>
            </div>

            <div className="bg-slate-100 p-4 lg:col-span-8">
              <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <Shield className="h-3.5 w-3.5 text-emerald-600" />
                  <span>GET {previewUrl}</span>
                </span>
                <span>Isolated Execution Frame</span>
              </div>
              <iframe
                key={previewUrl}
                title={`Zero-Trust Preview: ${activePreview.name}`}
                src={previewUrl}
                sandbox="allow-scripts"
                className="h-[420px] w-full rounded-md border border-slate-300 bg-white"
              />
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-sm text-slate-500">
            <Terminal className="mx-auto mb-2 h-6 w-6 text-slate-300" />
            No verified artifacts available for sandbox hosting.
          </div>
        )}
      </section>
    </div>
  );
};
