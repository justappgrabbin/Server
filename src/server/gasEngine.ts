import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import type {
  ArtifactKind,
  ArtifactLanguage,
  DiagnosticItem,
  IngestedArtifact,
  MeshNode,
  NeurosymbolicProof,
  OntologicalRoute,
  PreFlightStageResult,
  VerificationStatus,
  VmHardeningConfig,
} from '../types/gas.ts';
import { evaluateNeurosymbolicProof } from './neurosymbolicEngine.ts';

const CAPABILITY_SECRET =
  process.env.GAS_CAPABILITY_SECRET ||
  crypto.createHash('sha256').update(process.cwd()).digest('hex');

export function computeContentHash(source: string): string {
  return crypto.createHash('sha256').update(source, 'utf8').digest('hex');
}

export function createCapabilityToken(artifactId: string, contentHash: string): string {
  return crypto
    .createHmac('sha256', CAPABILITY_SECRET)
    .update(`${artifactId}:${contentHash.slice(0, 16)}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyCapabilityToken(
  artifactId: string,
  contentHash: string,
  token: string | undefined,
): boolean {
  if (!token) return false;
  const expected = createCapabilityToken(artifactId, contentHash);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
  } catch {
    return false;
  }
}

export function detectLanguage(filename: string, source: string): ArtifactLanguage {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.ts')) return 'ts';
  if (lower.endsWith('.jsx') || lower.endsWith('.js') || lower.endsWith('.mjs')) return 'js';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.svg')) return 'svg';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.md')) return 'md';
  if (source.trim().startsWith('<svg')) return 'svg';
  if (source.trim().startsWith('<!doctype') || source.trim().startsWith('<html')) return 'html';
  return 'ts';
}

export function inferStaticStructure(source: string, language: ArtifactLanguage) {
  const dependencies = new Set<string>();
  const exportsList = new Set<string>();

  const importRegex = /import\s+(?:[\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
  let match: RegExpExecArray | null;
  while ((match = importRegex.exec(source)) !== null) {
    dependencies.add(match[1]);
  }

  const exportRegex = /export\s+(?:default\s+)?(?:async\s+)?(?:function|const|class|type|interface)\s+([A-Za-z0-9_]+)/g;
  while ((match = exportRegex.exec(source)) !== null) {
    exportsList.add(match[1]);
  }

  let domain: OntologicalRoute['domain'] = 'function';
  let behaviorClass = 'logic-module';

  if (language === 'svg' || language === 'css') {
    domain = 'form';
    behaviorClass = language === 'svg' ? 'vector-layer-mesh' : 'style-surface';
  } else if (language === 'html') {
    domain = 'state-space';
    if (/canvas|requestAnimationFrame|tick|game|score/i.test(source)) {
      behaviorClass = 'interactive-game-space';
    } else if (/breath|focus|journal|meditat|habit|cadence/i.test(source)) {
      behaviorClass = 'self-cultivation-tool';
    } else {
      behaviorClass = 'sandbox-web-app';
    }
  } else if (language === 'tsx' || /React|useState|return\s*\(?\s*</.test(source)) {
    domain = 'form';
    behaviorClass = 'ui-mesh-component';
  } else if (language === 'json' || language === 'md') {
    domain = 'infrastructure';
    behaviorClass = 'manifest-spec';
  }

  return {
    dependencies: Array.from(dependencies),
    exports: Array.from(exportsList),
    domain,
    behaviorClass,
  };
}

function extractHtmlScripts(html: string): Array<{ code: string; lineOffset: number }> {
  const scripts: Array<{ code: string; lineOffset: number }> = [];
  const regex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const attrs = match[1] || '';
    if (/\bsrc\s*=/.test(attrs)) continue;
    const before = html.slice(0, match.index);
    const lineOffset = before.split('\n').length - 1;
    scripts.push({ code: match[2], lineOffset });
  }
  return scripts;
}

export async function verifyArtifactSource(params: {
  id: string;
  filename: string;
  source: string;
  language?: ArtifactLanguage;
  kind?: ArtifactKind;
  neuralPurpose?: string;
}): Promise<{
  language: ArtifactLanguage;
  status: VerificationStatus;
  stages: PreFlightStageResult[];
  proof: NeurosymbolicProof;
  route: OntologicalRoute;
  dependencies: string[];
  exports: string[];
}> {
  const language = params.language || detectLanguage(params.filename, params.source);
  const structure = inferStaticStructure(params.source, language);
  const contentHash = computeContentHash(params.source);

  // Stage 1: Real Syntax & Compilation Gate (esbuild)
  const syntaxStart = Date.now();
  const syntaxDiags: DiagnosticItem[] = [];
  try {
    if (language === 'ts' || language === 'tsx' || language === 'js' || language === 'css') {
      await esbuild.transform(params.source, {
        loader: language,
        sourcefile: params.filename,
        jsx: 'automatic',
        target: 'es2022',
      });
    } else if (language === 'json') {
      JSON.parse(params.source);
    } else if (language === 'html') {
      const scripts = extractHtmlScripts(params.source);
      for (const s of scripts) {
        try {
          await esbuild.transform(s.code, {
            loader: 'js',
            sourcefile: `${params.filename}#inline-script`,
            target: 'es2022',
          });
        } catch (err: unknown) {
          const buildErr = err as { errors?: Array<{ location?: { line?: number; column?: number }; text: string }> };
          if (buildErr?.errors?.length) {
            for (const e of buildErr.errors) {
              syntaxDiags.push({
                line: (e.location?.line ?? 1) + s.lineOffset,
                column: e.location?.column,
                severity: 'error',
                message: e.text,
                rule: 'ESBUILD-JS',
              });
            }
          } else {
            syntaxDiags.push({
              severity: 'error',
              message: err instanceof Error ? err.message : 'Inline script compilation failed',
              rule: 'ESBUILD-JS',
            });
          }
        }
      }
      if (!/<html|<div|<main|<body|<canvas|<svg/i.test(params.source)) {
        syntaxDiags.push({
          line: 1,
          severity: 'warning',
          message: 'HTML artifact lacks standard root element structure.',
          rule: 'HTML-STRUCT',
        });
      }
    } else if (language === 'svg') {
      if (!/<svg[\s>]/i.test(params.source) || !/<\/svg>/i.test(params.source)) {
        syntaxDiags.push({
          line: 1,
          severity: 'error',
          message: 'SVG artifact must contain balanced <svg>...</svg> tags.',
          rule: 'SVG-ROOT',
        });
      }
    }
  } catch (err: unknown) {
    const buildErr = err as { errors?: Array<{ location?: { line?: number; column?: number }; text: string }> };
    if (buildErr?.errors?.length) {
      for (const e of buildErr.errors) {
        syntaxDiags.push({
          line: e.location?.line,
          column: e.location?.column,
          severity: 'error',
          message: e.text,
          rule: `ESBUILD-${language.toUpperCase()}`,
        });
      }
    } else {
      syntaxDiags.push({
        line: 1,
        severity: 'error',
        message: err instanceof Error ? err.message : 'Syntax check failed',
        rule: 'SYNTAX-ERR',
      });
    }
  }
  const syntaxHasError = syntaxDiags.some((d) => d.severity === 'error');
  const syntaxStage: PreFlightStageResult = {
    id: 'syntax',
    name: 'Static Syntax & Compilation',
    status: syntaxHasError ? 'fail' : syntaxDiags.length > 0 ? 'warn' : 'pass',
    durationMs: Math.max(1, Date.now() - syntaxStart),
    summary: syntaxHasError
      ? `${syntaxDiags.filter((d) => d.severity === 'error').length} compilation error(s) blocked promotion.`
      : `Compiled ${language.toUpperCase()} AST cleanly with zero syntax errors.`,
    diagnostics: syntaxDiags,
  };

  // Stage 2: Security & Capability Boundary Scan
  const secStart = Date.now();
  const secDiags: DiagnosticItem[] = [];
  const lines = params.source.split('\n');
  const secRules: Array<{ regex: RegExp; rule: string; severity: 'error' | 'warning'; msg: string }> = [
    {
      regex: /\beval\s*\(/,
      rule: 'SEC-EVAL',
      severity: 'error',
      msg: 'Dynamic eval() violates zero-trust CSP and sandbox isolation.',
    },
    {
      regex: /\bnew\s+Function\s*\(/,
      rule: 'SEC-NEW-FUNC',
      severity: 'error',
      msg: 'new Function() bypasses static code verification.',
    },
    {
      regex: /\bdocument\.cookie\b/,
      rule: 'SEC-COOKIE-READ',
      severity: 'error',
      msg: 'Direct document.cookie access is prohibited in sandboxed artifacts.',
    },
    {
      regex: /\bwindow\.(top|parent)\b/,
      rule: 'SEC-HOST-ESCAPE',
      severity: 'error',
      msg: 'Parent frame traversal violates iframe zero-trust boundary.',
    },
    {
      regex: /\b(child_process|fs\.writeFile|process\.env)\b/,
      rule: 'SEC-HOST-OS',
      severity: 'error',
      msg: 'Host OS primitive detected inside front-end artifact.',
    },
    {
      regex: /\.innerHTML\s*=/,
      rule: 'SEC-INNER-HTML',
      severity: 'warning',
      msg: 'Direct innerHTML assignment should be replaced with textContent or sanitized DOM nodes.',
    },
    {
      regex: /<script[^>]+on\w+=|javascript:/i,
      rule: 'SEC-INLINE-URI',
      severity: 'error',
      msg: 'Unsafe javascript: URI or inline script event handler detected.',
    },
  ];

  lines.forEach((lineText, idx) => {
    for (const r of secRules) {
      if (r.regex.test(lineText)) {
        secDiags.push({
          line: idx + 1,
          severity: r.severity,
          message: r.msg,
          rule: r.rule,
        });
      }
    }
  });
  const secHasError = secDiags.some((d) => d.severity === 'error');
  const securityStage: PreFlightStageResult = {
    id: 'security',
    name: 'Zero-Trust Security Boundary',
    status: secHasError ? 'fail' : secDiags.length > 0 ? 'warn' : 'pass',
    durationMs: Math.max(1, Date.now() - secStart),
    summary: secHasError
      ? `${secDiags.filter((d) => d.severity === 'error').length} capability violation(s) flagged.`
      : secDiags.length > 0
        ? `${secDiags.length} hardening warning(s) noted; no host-escape vectors.`
        : 'Passed capability scan with zero host-escape or XSS vectors.',
    diagnostics: secDiags,
  };

  // Stage 3: CSP & Sandboxed Preview Readiness
  const sandboxStart = Date.now();
  const sandboxDiags: DiagnosticItem[] = [];
  lines.forEach((lineText, idx) => {
    if (/(https?:)?\/\/(cdn\.|unpkg\.com|jsdelivr\.net|fonts\.googleapis\.com)/i.test(lineText)) {
      sandboxDiags.push({
        line: idx + 1,
        severity: 'warning',
        message: 'External CDN reference will be blocked by strict sandbox CSP (default-src none). Bundle inline instead.',
        rule: 'CSP-EXTERNAL-DEP',
      });
    }
    if (/\bfetch\s*\(\s*['"]https?:\/\//i.test(lineText)) {
      sandboxDiags.push({
        line: idx + 1,
        severity: 'warning',
        message: 'Outbound network fetch blocked by connect-src none sandbox policy.',
        rule: 'CSP-CONNECT-BLOCKED',
      });
    }
  });
  const sandboxStage: PreFlightStageResult = {
    id: 'sandbox',
    name: 'CSP & Sandbox Preview Gate',
    status: sandboxDiags.length > 0 ? 'warn' : 'pass',
    durationMs: Math.max(1, Date.now() - sandboxStart),
    summary:
      sandboxDiags.length > 0
        ? `${sandboxDiags.length} external dependency warning(s) under strict offline CSP.`
        : 'Fully self-contained for strict sandbox="allow-scripts" CSP execution.',
    diagnostics: sandboxDiags,
  };

  // Stage 4: Deterministic State-Space Contract
  const detStart = Date.now();
  const detDiags: DiagnosticItem[] = [];
  if (/while\s*\(\s*true\s*\)/.test(params.source) && !/break|return/.test(params.source)) {
    detDiags.push({
      severity: 'error',
      message: 'Unbounded while(true) loop without break/return threatens browser sandbox responsiveness.',
      rule: 'DET-UNBOUNDED-LOOP',
    });
  }
  if (/Math\.random\(\)/.test(params.source) && structure.domain === 'state-space') {
    detDiags.push({
      severity: 'info',
      message: 'Uses non-seeded Math.random(); consider Mulberry32 seeded PRNG for strict replay determinism.',
      rule: 'DET-SEED-HINT',
    });
  }
  const detHasError = detDiags.some((d) => d.severity === 'error');
  const detStage: PreFlightStageResult = {
    id: 'determinism',
    name: 'State-Space Determinism Check',
    status: detHasError ? 'fail' : detDiags.some((d) => d.severity === 'warning') ? 'warn' : 'pass',
    durationMs: Math.max(1, Date.now() - detStart),
    summary: detHasError
      ? 'Unbounded execution loop detected.'
      : 'Execution bounds and state-space structure verified.',
    diagnostics: detDiags,
  };

  // Stage 5: Ontological Address & Trust Scoring
  const ontoStart = Date.now();
  const stagesBeforeOnto = [syntaxStage, securityStage, sandboxStage, detStage];
  const errorCount = stagesBeforeOnto.flatMap((s) => s.diagnostics).filter((d) => d.severity === 'error').length;
  const warnCount = stagesBeforeOnto.flatMap((s) => s.diagnostics).filter((d) => d.severity === 'warning').length;

  const trustScore = Math.max(0, Math.min(100, 100 - errorCount * 28 - warnCount * 6));
  const status: VerificationStatus =
    errorCount > 0 ? 'failed' : warnCount > 0 ? 'quarantined' : 'verified';

  const targetNodeId =
    structure.domain === 'form'
      ? 'node-ui-mesh-02'
      : structure.domain === 'state-space'
        ? 'node-synth-04'
        : structure.domain === 'infrastructure'
          ? 'node-ingress-01'
          : 'node-logic-swarm-03';

  const gasAddress = `gas://${structure.domain}/${structure.behaviorClass}/${contentHash.slice(0, 8)}`;
  const capabilityToken = createCapabilityToken(params.id, contentHash);

  const ontoStage: PreFlightStageResult = {
    id: 'ontology',
    name: 'Ontological Routing & Signature',
    status: status === 'failed' ? 'fail' : status === 'quarantined' ? 'warn' : 'pass',
    durationMs: Math.max(1, Date.now() - ontoStart),
    summary:
      status === 'failed'
        ? `Quarantined from mesh routing (Trust ${trustScore}/100). Fix compilation or security errors before dispatch.`
        : `Signed ${gasAddress} and routed to ${targetNodeId}.`,
    diagnostics: [],
  };

  const allStages = [...stagesBeforeOnto, ontoStage];
  const route: OntologicalRoute = {
    gasAddress,
    domain: structure.domain,
    behaviorClass: structure.behaviorClass,
    trustScore,
    contentHash,
    targetNodeId,
    capabilityToken,
  };
  const proof = evaluateNeurosymbolicProof({
    filename: params.filename,
    stages: allStages,
    route,
    neuralPurpose: params.neuralPurpose,
  });

  return {
    language,
    status,
    stages: allStages,
    proof,
    route,
    dependencies: structure.dependencies,
    exports: structure.exports,
  };
}

export function getInitialMeshNodes(): MeshNode[] {
  return [
    {
      id: 'node-ingress-01',
      hostname: 'gas-ingress-01.internal',
      role: 'ingress-gateway',
      swarm: 'infra',
      privateIp: '10.42.0.10',
      isolation: 'UID 1001 (gas-ingress) · nftables ingress-only',
      mountedArtifactIds: [],
    },
    {
      id: 'node-ui-mesh-02',
      hostname: 'gas-form-mesh-02.internal',
      role: 'interface-mesh',
      swarm: 'form',
      privateIp: '10.42.0.21',
      isolation: 'Podman rootless · read-only rootfs · CSP strict',
      mountedArtifactIds: [],
    },
    {
      id: 'node-logic-swarm-03',
      hostname: 'gas-func-swarm-03.internal',
      role: 'relational-swarm',
      swarm: 'function',
      privateIp: '10.42.0.32',
      isolation: 'systemd-nspawn · no-new-privileges · seccomp',
      mountedArtifactIds: [],
    },
    {
      id: 'node-synth-04',
      hostname: 'gas-statespace-04.internal',
      role: 'state-space-synth',
      swarm: 'form',
      privateIp: '10.42.0.44',
      isolation: 'Zero-trust iframe sandbox · capability token gate',
      mountedArtifactIds: [],
    },
  ];
}

export function getDefaultVmConfig(): VmHardeningConfig {
  return {
    hostname: 'gas-mesh-host-01',
    sshPort: 2222,
    adminUser: 'opsadmin',
    runnerUser: 'gas-runner',
    allowedCidr: '10.42.0.0/24',
    firewallEngine: 'nftables',
    containerRuntime: 'podman-rootless',
    proxyEngine: 'caddy',
    previewPort: 8443,
    cspPolicy:
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; frame-ancestors 'self';",
    requireCapabilityToken: true,
  };
}

export function generateVmProvisionBundle(cfg: VmHardeningConfig) {
  const sshdConfig = `# /etc/ssh/sshd_config.d/90-gas-hardened.conf
Port ${cfg.sshPort}
Protocol 2
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AuthenticationMethods publickey
AllowUsers ${cfg.adminUser}
X11Forwarding no
AllowAgentForwarding no
AllowTcpForwarding no
PermitTunnel no
MaxAuthTries 3
ClientAliveInterval 300
ClientAliveCountMax 2
`;

  const firewallFile =
    cfg.firewallEngine === 'nftables'
      ? {
          filename: 'nftables.conf',
          path: '/etc/nftables.conf',
          description: 'Default-drop nftables ruleset permitting key-only SSH and private-LAN zero-trust preview.',
          content: `#!/usr/sbin/nft -f
flush ruleset

table inet gas_filter {
  chain input {
    type filter hook input priority 0; policy drop;
    iif "lo" accept
    ct state established,related accept
    ip saddr ${cfg.allowedCidr} tcp dport ${cfg.sshPort} accept
    ip saddr ${cfg.allowedCidr} tcp dport ${cfg.previewPort} accept
    log prefix "GAS-NFT-DROP: " drop
  }
  chain forward {
    type filter hook forward priority 0; policy drop;
  }
  chain output {
    type filter hook output priority 0; policy accept;
    # Restrict ${cfg.runnerUser} outbound network access to prevent exfiltration
    meta skuid "${cfg.runnerUser}" ip daddr != ${cfg.allowedCidr} drop
  }
}
`,
        }
      : {
          filename: 'ufw-hardening.sh',
          path: '/usr/local/sbin/ufw-hardening.sh',
          description: 'UFW firewall configuration locking ingress to private mesh CIDR.',
          content: `#!/usr/bin/env bash
set -euo pipefail
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow from ${cfg.allowedCidr} to any port ${cfg.sshPort} proto tcp comment "Key-only SSH"
ufw allow from ${cfg.allowedCidr} to any port ${cfg.previewPort} proto tcp comment "Zero-Trust Preview Proxy"
ufw deny out from any to any owner ${cfg.runnerUser} || true
ufw --force enable
ufw status verbose
`,
        };

  const proxyFile =
    cfg.proxyEngine === 'caddy'
      ? {
          filename: 'Caddyfile',
          path: '/etc/caddy/Caddyfile',
          description: 'Zero-trust reverse proxy enforcing strict CSP and sandbox isolation headers.',
          content: `:${cfg.previewPort} {
  tls internal
  @missing_token {
    ${cfg.requireCapabilityToken ? 'not query token=*' : 'path /__never__'}
  }
  respond @missing_token "403 Capability Token Required" 403

  header {
    Content-Security-Policy "${cfg.cspPolicy}"
    X-Content-Type-Options "nosniff"
    X-Frame-Options "SAMEORIGIN"
    Referrer-Policy "no-referrer"
    Permissions-Policy "camera=(), microphone=(), geolocation=()"
    -Server
  }

  reverse_proxy 127.0.0.1:3000
}
`,
        }
      : {
          filename: 'gas-preview.nginx.conf',
          path: '/etc/nginx/sites-available/gas-preview.conf',
          description: 'Hardened Nginx reverse proxy with capability gate and CSP enforcement.',
          content: `server {
  listen ${cfg.previewPort} ssl http2;
  server_name ${cfg.hostname}.internal;

  add_header Content-Security-Policy "${cfg.cspPolicy}" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header Referrer-Policy "no-referrer" always;

  location /api/sandbox/preview/ {
    ${cfg.requireCapabilityToken ? 'if ($arg_token = "") { return 403; }' : ''}
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_hide_header X-Powered-By;
  }
}
`,
        };

  const containerUnit =
    cfg.containerRuntime === 'podman-rootless'
      ? {
          filename: 'gas-build-runner.container',
          path: `/home/${cfg.runnerUser}/.config/containers/systemd/gas-build-runner.container`,
          description: 'Rootless Podman Quadlet unit with read-only rootfs and dropped Linux capabilities.',
          content: `[Unit]
Description=GAS Autonomous Build & Sandbox Runner (Rootless)
After=network-online.target

[Container]
Image=ghcr.io/gas-mesh/node-sandbox:22-alpine
UserNS=keep-id
ReadOnly=true
DropCapability=ALL
NoNewPrivileges=true
SecurityLabelDisable=false
Network=slirp4netns:allow_host_loopback=false
PublishPort=127.0.0.1:3000:3000
Volume=/srv/gas/verified-artifacts:/app/artifacts:ro,Z
Tmpfs=/tmp:rw,noexec,nosuid,size=128m

[Service]
Restart=always
TimeoutStartSec=30

[Install]
WantedBy=default.target
`,
        }
      : {
          filename: 'gas-sandbox.service',
          path: '/etc/systemd/system/gas-sandbox.service',
          description: 'Isolated systemd-nspawn container service for untrusted artifact preview.',
          content: `[Unit]
Description=GAS Ephemeral Sandbox Host
After=network.target

[Service]
ExecStart=/usr/bin/systemd-nspawn --boot --ephemeral --read-only \\
  --machine=gas-sandbox --directory=/var/lib/machines/gas-alpine \\
  --private-network --capability=CAP_NET_BIND_SERVICE \\
  --bind-ro=/srv/gas/verified-artifacts:/srv/artifacts
User=${cfg.runnerUser}
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
NoNewPrivileges=yes

[Install]
WantedBy=multi-user.target
`,
        };

  const cloudInit = `#cloud-config
hostname: ${cfg.hostname}
users:
  - name: ${cfg.adminUser}
    groups: sudo
    shell: /bin/bash
    ssh_authorized_keys:
      - ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIReplaceWithYourHardwareOrEd25519PublicKey ${cfg.adminUser}@workstation
  - name: ${cfg.runnerUser}
    system: true
    shell: /usr/sbin/nologin
    create_home: true
package_update: true
packages:
  - ${cfg.firewallEngine}
  - ${cfg.proxyEngine}
  - ${cfg.containerRuntime === 'podman-rootless' ? 'podman' : 'systemd-container'}
  - fail2ban
runcmd:
  - mkdir -p /srv/gas/quarantine /srv/gas/verified-artifacts
  - chown -R ${cfg.runnerUser}:${cfg.runnerUser} /srv/gas
  - chmod 0750 /srv/gas/quarantine /srv/gas/verified-artifacts
  - systemctl restart ssh
`;

  return [
    {
      filename: 'cloud-init.yaml',
      path: '/etc/cloud/cloud.cfg.d/99-gas-vm.yaml',
      description: 'Automated Linux VM bootstrap with isolated non-login runner user and quarantine folders.',
      content: cloudInit,
    },
    {
      filename: '90-gas-hardened.conf',
      path: '/etc/ssh/sshd_config.d/90-gas-hardened.conf',
      description: 'Key-only ED25519 SSH configuration disabling root and password login.',
      content: sshdConfig,
    },
    firewallFile,
    proxyFile,
    containerUnit,
  ];
}

export async function createSeededArtifacts(): Promise<IngestedArtifact[]> {
  const now = new Date().toISOString();

  const starterDefinitions: Array<{
    id: string;
    name: string;
    filename: string;
    kind: ArtifactKind;
    purpose: string;
    source: string;
  }> = [
    {
      id: 'art-cultivation-01',
      name: 'Coherent Breath Cadence',
      filename: 'coherent-breath-cadence.html',
      kind: 'cultivation',
      purpose: 'Self-cultivation coherence pacer driving 4-4-6-2 parasympathetic breathing cycles via deterministic phase ticks.',
      source: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  body { margin: 0; font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; display: grid; place-items: center; min-height: 100vh; }
  .panel { text-align: center; padding: 32px; border: 1px solid #334155; border-radius: 14px; background: #1e293b; width: 320px; }
  .ring { width: 120px; height: 120px; margin: 20px auto; border-radius: 999px; border: 3px solid #38bdf8; display: grid; place-items: center; transition: transform 0.6s ease; font-size: 18px; font-weight: 600; }
  button { background: #2563eb; color: #fff; border: none; padding: 10px 18px; border-radius: 8px; cursor: pointer; font-weight: 600; }
  .meta { color: #94a3b8; font-size: 13px; margin-top: 12px; }
</style>
</head>
<body>
  <div class="panel">
    <h2 style="margin:0 0 6px 0;font-size:18px;">Coherent Breath Cadence</h2>
    <div id="ring" class="ring">Ready</div>
    <button id="toggle">Start Session</button>
    <div id="cycle" class="meta">Cycles completed: 0</div>
  </div>
  <script>
    const phases = [
      { label: 'Inhale', secs: 4, scale: 1.18 },
      { label: 'Hold', secs: 4, scale: 1.18 },
      { label: 'Exhale', secs: 6, scale: 0.86 },
      { label: 'Rest', secs: 2, scale: 0.86 }
    ];
    let running = false, timer = null, phaseIdx = 0, secLeft = phases[0].secs, cycles = 0;
    const ring = document.getElementById('ring');
    const btn = document.getElementById('toggle');
    const cycleEl = document.getElementById('cycle');
    function render() {
      const p = phases[phaseIdx];
      ring.textContent = p.label + ' ' + secLeft + 's';
      ring.style.transform = 'scale(' + p.scale + ')';
      cycleEl.textContent = 'Cycles completed: ' + cycles;
    }
    btn.addEventListener('click', () => {
      running = !running;
      btn.textContent = running ? 'Pause Session' : 'Resume Session';
      if (running) {
        render();
        timer = setInterval(() => {
          secLeft -= 1;
          if (secLeft <= 0) {
            phaseIdx = (phaseIdx + 1) % phases.length;
            if (phaseIdx === 0) cycles += 1;
            secLeft = phases[phaseIdx].secs;
          }
          render();
        }, 1000);
      } else {
        clearInterval(timer);
      }
    });
  </script>
</body>
</html>`,
    },
    {
      id: 'art-game-02',
      name: 'Seeded State-Space Automaton',
      filename: 'state-space-automaton.html',
      kind: 'game',
      purpose: 'Deterministic cellular energy puzzle driven by a Mulberry32 seeded PRNG and reversible state transitions.',
      source: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  body { margin: 0; font-family: system-ui, sans-serif; background: #f8fafc; color: #0f172a; display: grid; place-items: center; min-height: 100vh; }
  .wrap { background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; width: 320px; }
  .grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin: 14px 0; }
  .cell { aspect-ratio: 1; border-radius: 6px; border: 1px solid #cbd5e1; cursor: pointer; background: #f1f5f9; }
  .cell.on { background: #2563eb; border-color: #1d4ed8; }
  .row { display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
  button { background: #0f172a; color: #fff; border: none; padding: 6px 12px; border-radius: 6px; cursor: pointer; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="row"><strong>Deterministic Alignment Grid</strong><span id="moves">Moves: 0</span></div>
    <div id="grid" class="grid"></div>
    <div class="row"><span id="status">Align all cells</span><button id="reset">Reset Seed</button></div>
  </div>
  <script>
    function mulberry32(a) {
      return function() {
        let t = a += 0x6D2B79F5;
        t = Math.imul(t ^ t >>> 15, t | 1);
        t ^= t + Math.imul(t ^ t >>> 7, t | 61);
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }
    let state = [], moves = 0;
    const gridEl = document.getElementById('grid');
    const movesEl = document.getElementById('moves');
    const statusEl = document.getElementById('status');
    function toggleIdx(i) {
      const r = Math.floor(i / 5), c = i % 5;
      [[r,c],[r-1,c],[r+1,c],[r,c-1],[r,c+1]].forEach(([nr,nc]) => {
        if (nr >= 0 && nr < 5 && nc >= 0 && nc < 5) state[nr * 5 + nc] = !state[nr * 5 + nc];
      });
    }
    function init() {
      const rand = mulberry32(4207);
      state = Array(25).fill(true);
      for (let k = 0; k < 6; k++) toggleIdx(Math.floor(rand() * 25));
      moves = 0;
      render();
    }
    function render() {
      gridEl.textContent = '';
      state.forEach((on, idx) => {
        const b = document.createElement('button');
        b.className = 'cell' + (on ? ' on' : '');
        b.addEventListener('click', () => { toggleIdx(idx); moves++; render(); });
        gridEl.appendChild(b);
      });
      movesEl.textContent = 'Moves: ' + moves;
      const aligned = state.every(Boolean);
      statusEl.textContent = aligned ? 'State-Space Solved!' : 'Align all cells';
    }
    document.getElementById('reset').addEventListener('click', init);
    init();
  </script>
</body>
</html>`,
    },
    {
      id: 'art-swarm-03',
      name: 'Relational Particle Router',
      filename: 'relational-router.ts',
      kind: 'component',
      purpose: 'Evaluates behavioral similarity across ingested TypeScript modules to route emergent execution pipelines.',
      source: `export interface BehavioralSignature {
  address: string;
  inputs: string[];
  outputs: string[];
}

export function computeAffinity(a: BehavioralSignature, b: BehavioralSignature): number {
  const overlap = a.outputs.filter((out) => b.inputs.includes(out)).length;
  const unionSize = new Set([...a.outputs, ...b.inputs]).size || 1;
  return Number((overlap / unionSize).toFixed(3));
}

export function routeSwarmPipeline(nodes: BehavioralSignature[]): string[] {
  if (nodes.length === 0) return [];
  const ordered: BehavioralSignature[] = [nodes[0]];
  const remaining = nodes.slice(1);
  while (remaining.length > 0) {
    const last = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < remaining.length; i++) {
      const score = computeAffinity(last, remaining[i]);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return ordered.map((n) => n.address);
}
`,
    },
    {
      id: 'art-broken-04',
      name: 'Quarantined Telemetry Widget',
      filename: 'broken-telemetry-widget.tsx',
      kind: 'component',
      purpose: 'Incoming unverified widget demonstrating pre-flight compilation error detection and security quarantine.',
      source: `import { useState } from 'react';

export function BrokenTelemetryWidget({ expression }: { expression: string }) {
  const [value, setValue] = useState<number>(0);

  const runUnsafe = () => {
    const computed = eval(expression);
    setValue(Number(computed));
  // Missing closing brace intentionally triggers esbuild syntax failure

  return (
    <div>
      <button onClick={runUnsafe}>Evaluate</button>
      <span>{value}</span>
    </div>
  );
}
`,
    },
  ];

  const artifacts: IngestedArtifact[] = [];
  for (const def of starterDefinitions) {
    const verified = await verifyArtifactSource({
      id: def.id,
      filename: def.filename,
      source: def.source,
      kind: def.kind,
      neuralPurpose: def.purpose,
    });
    artifacts.push({
      id: def.id,
      name: def.name,
      filename: def.filename,
      language: verified.language,
      kind: def.kind,
      source: def.source,
      purpose: def.purpose,
      dependencies: verified.dependencies,
      exports: verified.exports,
      status: verified.status,
      stages: verified.stages,
      proof: verified.proof,
      route: verified.route,
      createdAt: now,
      updatedAt: now,
    });
  }

  return artifacts;
}
