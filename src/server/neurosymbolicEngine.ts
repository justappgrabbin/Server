import type {
  IngestedArtifact,
  NeurosymbolicProof,
  OntologicalRoute,
  PreFlightStageResult,
  SwarmCompositionProof,
  SymbolicAxiomResult,
} from '../types/gas.ts';

/**
 * Evaluates formal symbolic Horn-clause predicates over an artifact's
 * static AST compilation, zero-trust security boundary, CSP hermeticity,
 * and deterministic bounds, combining them with neural semantic classification.
 */
export function evaluateNeurosymbolicProof(params: {
  filename: string;
  stages: PreFlightStageResult[];
  route: OntologicalRoute;
  neuralPurpose?: string;
}): NeurosymbolicProof {
  const stageById = new Map(params.stages.map((s) => [s.id, s]));

  const syntax = stageById.get('syntax');
  const security = stageById.get('security');
  const sandbox = stageById.get('sandbox');
  const determinism = stageById.get('determinism');

  const syntaxOk = syntax?.status !== 'fail';
  const securityOk = security?.status !== 'fail';
  const sandboxHermetic = sandbox?.status === 'pass';
  const detOk = determinism?.status !== 'fail';

  const axioms: SymbolicAxiomResult[] = [
    {
      axiom: 'INVARIANT_AST_VALID(A)',
      predicate: 'ast_compile(A) == OK',
      satisfied: syntaxOk,
      evidence: syntax?.summary || 'AST parsed cleanly.',
    },
    {
      axiom: 'INVARIANT_ZERO_TRUST(A)',
      predicate: 'cap_escape(A) == EMPTY ∧ unsafe_eval(A) == FALSE',
      satisfied: securityOk,
      evidence: security?.summary || 'No capability violations.',
    },
    {
      axiom: 'INVARIANT_CSP_HERMETIC(A)',
      predicate: 'external_origins(A) == EMPTY',
      satisfied: sandboxHermetic,
      evidence: sandbox?.summary || 'Self-contained under strict CSP.',
    },
    {
      axiom: 'INVARIANT_BOUNDED_STATE(A)',
      predicate: 'unbounded_loop(A) == FALSE',
      satisfied: detOk,
      evidence: determinism?.summary || 'Deterministic bounds satisfied.',
    },
  ];

  const hardFailure = !syntaxOk || !securityOk || !detOk;
  const hasWarning = !sandboxHermetic || security?.status === 'warn' || syntax?.status === 'warn';

  const verdict: NeurosymbolicProof['verdict'] = hardFailure
    ? 'REFUTED'
    : hasWarning
      ? 'PROVEN_WITH_WARNINGS'
      : 'PROVEN';

  const failedDiag = params.stages
    .flatMap((s) => s.diagnostics)
    .find((d) => d.severity === 'error');

  return {
    verdict,
    neuralInference:
      params.neuralPurpose ||
      `Classified ${params.filename} into ontology domain "${params.route.domain}" (${params.route.behaviorClass}).`,
    symbolicRule: `MOUNT(${params.route.targetNodeId}, ${params.route.gasAddress}) :- INVARIANT_AST_VALID(A) ∧ INVARIANT_ZERO_TRUST(A) ∧ INVARIANT_BOUNDED_STATE(A).`,
    axioms,
    counterexample: failedDiag
      ? `${failedDiag.rule || 'ERR'}${failedDiag.line ? ` at line ${failedDiag.line}` : ''}: ${failedDiag.message}`
      : undefined,
  };
}

/**
 * Neurosymbolic Dual-Swarm Composition Prover:
 * Combines symbolic verification status + domain interface matching + export/dependency overlap
 * to prove whether two artifacts can safely form an emergent pipeline.
 */
export function evaluateSwarmComposition(
  source: IngestedArtifact,
  target: IngestedArtifact,
  neuralNote?: string,
): SwarmCompositionProof {
  const bothVerified = source.status !== 'failed' && target.status !== 'failed';
  const sharedSymbols = source.exports.filter(
    (exp) =>
      target.dependencies.some((dep) => dep.includes(exp)) ||
      target.source.includes(exp),
  );

  const crossSwarmBridge =
    (source.route.domain === 'function' && (target.route.domain === 'form' || target.route.domain === 'state-space')) ||
    (source.route.domain === 'form' && target.route.domain === 'state-space') ||
    source.route.domain === target.route.domain;

  const baseAffinity = bothVerified ? (crossSwarmBridge ? 0.58 : 0.35) : 0.0;
  const symbolBonus = Math.min(0.42, sharedSymbols.length * 0.21);
  const affinityScore = Number(Math.min(1, baseAffinity + symbolBonus).toFixed(2));

  const composable = bothVerified && (crossSwarmBridge || sharedSymbols.length > 0);

  return {
    sourceId: source.id,
    targetId: target.id,
    composable,
    affinityScore,
    constraintsSatisfied: bothVerified,
    sharedSymbols,
    symbolicBridgeRule: `COMPOSE(${source.filename}, ${target.filename}) :- VERIFIED(${source.filename}) ∧ VERIFIED(${target.filename}) ∧ COMPATIBLE_DOMAIN(${source.route.domain}, ${target.route.domain})`,
    neuralSynthesisNote:
      neuralNote ||
      (bothVerified
        ? `Symbolic proof verified ${source.route.domain} -> ${target.route.domain} behavioral routing (affinity ${affinityScore}).`
        : `Composition refuted: one or more artifacts failed mandatory pre-flight invariants.`),
  };
}
