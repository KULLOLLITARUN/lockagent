import type { Finding, Severity } from '@agentseal/core';
import { TOOL_NAME, VERSION } from './version.js';

// GitHub ranks security alerts by this score, not by `level`.
const SECURITY_SEVERITY: Readonly<Record<Severity, string>> = {
  critical: '9.5',
  high: '8.0',
  medium: '5.5',
  low: '3.0',
  info: '0.0',
};

/** SARIF 2.1.0. Paths are relative to the scan root, so scan the repository root in CI. */
export function toSarif(findings: readonly Finding[]): unknown {
  const rules = new Map(findings.map((finding) => [finding.ruleId, finding]));
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: TOOL_NAME,
            semanticVersion: VERSION,
            rules: [...rules.values()].map((finding) => ({
              id: finding.ruleId,
              shortDescription: { text: finding.message },
              help: { text: finding.remediation },
              properties: {
                tags: ['security', ...finding.mappings],
                'security-severity': SECURITY_SEVERITY[finding.severity],
              },
            })),
          },
        },
        results: findings.map((finding) => ({
          ruleId: finding.ruleId,
          level: level(finding.severity),
          message: { text: finding.message },
          locations: [
            {
              physicalLocation: {
                artifactLocation: {
                  uri: finding.artifact.path.split('/').map(encodeURIComponent).join('/'),
                },
                region: region(finding),
              },
            },
          ],
          partialFingerprints: { 'agentseal/v1': finding.fingerprint },
        })),
      },
    ],
  };
}

function level(severity: Severity): 'error' | 'warning' | 'note' {
  if (severity === 'critical' || severity === 'high') return 'error';
  return severity === 'medium' ? 'warning' : 'note';
}

function region(finding: Finding): Record<string, number> {
  for (const evidence of finding.evidence) {
    if (evidence.type === 'text') return { startLine: evidence.line, startColumn: evidence.column };
    if (evidence.type === 'unicode') return { charOffset: evidence.offset, charLength: 1 };
  }
  return { startLine: 1 };
}
