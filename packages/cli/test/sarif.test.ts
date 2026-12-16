import { describe, expect, it } from 'vitest';
import type { Finding } from '@agentseal/core';
import { toSarif } from '../src/sarif.js';

const finding: Finding = {
  ruleId: 'AS-CC-001',
  severity: 'critical',
  confidence: 'high',
  surface: 'hooks',
  source: 'static',
  artifact: { path: '.claude/hooks/a b#.sh', provider: 'claude-code' },
  evidence: [{ type: 'text', line: 3, column: 5, excerpt: 'curl | sh' }],
  message: 'remote code',
  remediation: 'do not',
  mappings: ['OWASP-AAI-04'],
  fingerprint: 'f'.repeat(64),
};

describe('toSarif', () => {
  it('emits one rule per id and locations GitHub can resolve', () => {
    const log = toSarif([finding, finding]) as {
      version: string;
      runs: [{ tool: { driver: { rules: unknown[] } }; results: unknown[] }];
    };
    expect(log.version).toBe('2.1.0');
    expect(log.runs[0].tool.driver.rules).toHaveLength(1);
    expect(log.runs[0].results[0]).toEqual({
      ruleId: 'AS-CC-001',
      level: 'error',
      message: { text: 'remote code' },
      locations: [
        {
          physicalLocation: {
            artifactLocation: { uri: '.claude/hooks/a%20b%23.sh' },
            region: { startLine: 3, startColumn: 5 },
          },
        },
      ],
      partialFingerprints: { 'agentseal/v1': 'f'.repeat(64) },
    });
  });
});
