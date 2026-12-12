export type ArtifactKind =
  | 'component'
  | 'app'
  | 'game'
  | 'cultivation'
  | 'asset'
  | 'document';

export type ArtifactLanguage =
  | 'tsx'
  | 'ts'
  | 'js'
  | 'html'
  | 'css'
  | 'svg'
  | 'json'
  | 'md';

export type VerificationStatus =
  | 'pending'
  | 'verified'
  | 'quarantined'
  | 'failed';

export type StageStatus = 'pass' | 'warn' | 'fail';

export interface DiagnosticItem {
  line?: number;
  column?: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  rule?: string;
}

export interface PreFlightStageResult {
  id: 'syntax' | 'security' | 'sandbox' | 'determinism' | 'ontology';
  name: string;
  status: StageStatus;
  durationMs: number;
  summary: string;
  diagnostics: DiagnosticItem[];
}

export interface SymbolicAxiomResult {
  axiom: string;
  predicate: string;
  satisfied: boolean;
  evidence: string;
}

export interface NeurosymbolicProof {
  verdict: 'PROVEN' | 'PROVEN_WITH_WARNINGS' | 'REFUTED';
  neuralInference: string;
  symbolicRule: string;
  axioms: SymbolicAxiomResult[];
  counterexample?: string;
}

export interface OntologicalRoute {
  gasAddress: string;
  domain: 'form' | 'function' | 'state-space' | 'infrastructure';
  behaviorClass: string;
  trustScore: number;
  contentHash: string;
  targetNodeId: string;
  capabilityToken: string;
}

export interface IngestedArtifact {
  id: string;
  name: string;
  filename: string;
  language: ArtifactLanguage;
  kind: ArtifactKind;
  source: string;
  purpose: string;
  dependencies: string[];
  exports: string[];
  status: VerificationStatus;
  stages: PreFlightStageResult[];
  proof: NeurosymbolicProof;
  route: OntologicalRoute;
  createdAt: string;
  updatedAt: string;
}

export interface MeshNode {
  id: string;
  hostname: string;
  role:
    | 'ingress-gateway'
    | 'interface-mesh'
    | 'relational-swarm'
    | 'state-space-synth';
  swarm: 'form' | 'function' | 'infra';
  privateIp: string;
  isolation: string;
  mountedArtifactIds: string[];
}

export interface VmHardeningConfig {
  hostname: string;
  sshPort: number;
  adminUser: string;
  runnerUser: string;
  allowedCidr: string;
  firewallEngine: 'ufw' | 'nftables';
  containerRuntime: 'podman-rootless' | 'systemd-nspawn';
  proxyEngine: 'caddy' | 'nginx';
  previewPort: number;
  cspPolicy: string;
  requireCapabilityToken: boolean;
}

export interface ProvisionFile {
  filename: string;
  path: string;
  description: string;
  content: string;
}

export interface SwarmCompositionProof {
  sourceId: string;
  targetId: string;
  composable: boolean;
  affinityScore: number;
  symbolicBridgeRule: string;
  neuralSynthesisNote: string;
  sharedSymbols: string[];
  constraintsSatisfied: boolean;
}
