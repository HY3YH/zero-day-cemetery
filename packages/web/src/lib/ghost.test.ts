import { ghostCommentaryFor } from './ghost';
import { demoVulnerabilities } from '../data/demo-data';

const sample = demoVulnerabilities[0];

describe('ghost comedy engine', () => {
  it('is deterministic for the same vulnerability', () => {
    if (!sample) throw new Error('expected a demo vulnerability');
    expect(ghostCommentaryFor(sample)).toEqual(ghostCommentaryFor(sample));
  });

  it('always pairs humor with a plain operational summary', () => {
    const highPriority = demoVulnerabilities.find((item) => item.priority.score >= 70);
    if (!highPriority) throw new Error('expected a high-priority demo vulnerability');
    const result = ghostCommentaryFor(highPriority);
    expect(result.commentary.length).toBeGreaterThan(0);
    expect(result.operationalSummary).toContain(highPriority.id);
    expect(result.operationalSummary).toContain(`${highPriority.priority.score}/100`);
  });

  it('never implies unverified exploitation and stays tasteful', () => {
    for (const vulnerability of demoVulnerabilities) {
      const { commentary } = ghostCommentaryFor(vulnerability);
      expect(commentary.toLowerCase()).not.toMatch(/exploited|breached|owned|victim/);
    }
  });

  it('classifies a remediated record into the resting context', () => {
    const remediated = demoVulnerabilities.find((item) => item.officialState === 'REMEDIATED');
    if (!remediated) throw new Error('expected a remediated demo vulnerability');
    expect(ghostCommentaryFor(remediated).context).toBe('REMEDIATED');
  });
});
