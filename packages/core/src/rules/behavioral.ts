import type { Artifact, FactBundle, Finding, TraceEvent } from '../types.js';
import { evaluateRule } from './evaluate.js';
import { buildFinding, compareFindings } from './findings.js';
import { builtinRulesDir, loadRulesFromDir, type RulePack } from './load.js';

/** Kept apart from the static pack: `scan` never has a trace to evaluate. */
export function loadBehavioralRules(): Promise<RulePack> {
  return loadRulesFromDir(`${builtinRulesDir()}behavioral`);
}

/** Evaluate trace rules against one sandbox run, attributed to what was run. */
export function evaluateTrace(
  pack: RulePack,
  trace: readonly TraceEvent[],
  target: Pick<Artifact, 'path' | 'provider'>,
): Finding[] {
  const bundle: FactBundle = {
    artifact: target as Artifact, // trace predicates never read the artifact
    content: null,
    json: null,
    unicode: null,
    ast: null,
    trace,
    mcp: null,
    registry: null,
    available: new Set(['trace']),
  };
  return pack.rules
    .flatMap((rule) => {
      const result = evaluateRule(rule, bundle);
      return result.matched
        ? [buildFinding(rule.rule, target, result.evidence, 'behavioral')]
        : [];
    })
    .sort(compareFindings);
}
