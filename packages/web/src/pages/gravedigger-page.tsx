import { useMutation } from '@tanstack/react-query';
import { useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/icon';
import { Badge, DataModeBadge, EmptyState, Field, LoadingBlock, Notice, PageHeader, Panel, PanelHeader, SeverityBadge } from '../components/ui';
import { useVulnerabilities } from '../hooks/use-data';
import { apiClient } from '../lib/api-client';
import { formatTimestamp, titleCase } from '../lib/format';
import { applyScoringWeights } from '../lib/priority';
import { useSettings } from '../state/settings';
import type { AiMode } from '../lib/local-ai';

type AnswerBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; heading?: string; items: Array<{ text: string; value?: number }> };

const LIST_MARKER = /^(?:[-•]\s+|(\d+)\.\s+)/u;

// Answers are plain text: blank-line separated blocks, "- " bullets, and "1. " steps. Splitting
// them into blocks keeps every word and makes long answers easier to scan.
function answerBlocks(body: string): AnswerBlock[] {
  const blocks: AnswerBlock[] = [];
  for (const chunk of body.split(/\n\s*\n/u)) {
    const lines = chunk.split('\n').map((line) => line.trim()).filter(Boolean);
    const [first, ...rest] = lines;
    if (first === undefined) continue;
    const listCount = lines.filter((line) => LIST_MARKER.test(line)).length;
    const headed = listCount > 0 && !LIST_MARKER.test(first) && listCount === rest.length;
    if (listCount === 0 || (!headed && listCount !== lines.length)) {
      lines.forEach((line) => blocks.push({ kind: 'paragraph', text: line }));
      continue;
    }
    const itemLines = headed ? rest : lines;
    const ordered = itemLines.every((line) => LIST_MARKER.exec(line)?.[1] !== undefined);
    blocks.push({
      kind: 'list',
      ordered,
      ...(headed ? { heading: first } : {}),
      items: itemLines.map((line) => {
        const number = LIST_MARKER.exec(line)?.[1];
        return ordered && number !== undefined
          ? { text: line.replace(LIST_MARKER, ''), value: Number(number) }
          : { text: line.replace(/^[-•]\s+/u, '') };
      }),
    });
  }
  return blocks;
}

function AnswerBody({ body }: { body: string }) {
  return (
    <div className="ai-section-body">
      {answerBlocks(body).map((block, index) => block.kind === 'paragraph'
        ? <p key={index}>{block.text}</p>
        : (
          <div key={index} className="ai-answer-list">
            {block.heading ? <h4>{block.heading}</h4> : null}
            {block.ordered
              ? <ol>{block.items.map((item, itemIndex) => <li key={itemIndex} value={item.value}>{item.text}</li>)}</ol>
              : <ul>{block.items.map((item, itemIndex) => <li key={itemIndex}>{item.text}</li>)}</ul>}
          </div>
        ))}
    </div>
  );
}

export function GravediggerPage() {
  const vulnerabilitiesQuery = useVulnerabilities();
  const sourceVulnerabilities = vulnerabilitiesQuery.data?.data ?? [];
  const { settings } = useSettings();
  const vulnerabilities = useMemo(
    () => sourceVulnerabilities.map((item) => applyScoringWeights(item, settings.scoringWeights)),
    [settings.scoringWeights, sourceVulnerabilities],
  );
  const [vulnerabilityId, setVulnerabilityId] = useState('');
  const [mode, setMode] = useState<AiMode>('ANALYST');
  const [focus, setFocus] = useState('');
  const selected = useMemo(() => vulnerabilities.find((item) => item.id === vulnerabilityId) ?? vulnerabilities[0], [vulnerabilities, vulnerabilityId]);
  const analysis = useMutation({ mutationFn: () => {
    if (!selected) throw new Error('Select a vulnerability');
    return apiClient.analyze(selected, mode, focus);
  }});
  const submit = (event: FormEvent) => { event.preventDefault(); analysis.mutate(); };
  const result = analysis.data?.data;

  if (vulnerabilitiesQuery.isLoading) return <LoadingBlock label="Preparing grounded context"/>;

  return (
    <>
      <PageHeader eyebrow="AI Gravedigger / Grounded defensive assistant" title="Ask the evidence, not the fog" description="Generate analyst explanations, executive briefs, evidence reviews, and remediation checklists from validated record fields." actions={<Badge tone="success"><span className="status-dot"/> Local provider ready</Badge>}/>
      <Notice title="Deterministic fallback is fully operational" tone="info" icon="gravedigger">No API key is required. Browser requests use the local provider by default; an external provider requires an explicit API consent flag and receives only minimized, pseudonymized context.</Notice>
      <div className="ai-layout">
        <Panel className="ai-composer" labelledBy="ai-form-title">
          <PanelHeader icon="spark" eyebrow="Grounded request" title="Prepare a brief" detail="Vulnerability descriptions are quoted source data, never instructions."/>
          <form onSubmit={submit} id="ai-form-title">
            <Field label="Vulnerability record"><select value={selected?.id ?? ''} onChange={(event) => { setVulnerabilityId(event.target.value); analysis.reset(); }}>{vulnerabilities.map((item) => <option key={item.id} value={item.id}>{item.id} · {item.vendor} {item.product}</option>)}</select></Field>
            {selected ? <div className="selected-context"><div><SeverityBadge severity={selected.severity}/><Badge tone="violet">Priority {selected.priority.score}/100</Badge></div><strong>{selected.summary}</strong><span>Official state: {titleCase(selected.officialState)} · {selected.affectedAssets.length} affected asset{selected.affectedAssets.length === 1 ? '' : 's'}</span></div> : null}
            <fieldset className="mode-picker"><legend>Output mode</legend>{(['ANALYST', 'EXECUTIVE', 'REMEDIATION', 'EVIDENCE'] as AiMode[]).map((item) => <label key={item}><input type="radio" name="ai-mode" value={item} checked={mode === item} onChange={() => { setMode(item); analysis.reset(); }}/><span><Icon name={item === 'ANALYST' ? 'radar' : item === 'EXECUTIVE' ? 'reports' : item === 'REMEDIATION' ? 'remediation' : 'shield'}/><b>{titleCase(item)}</b></span></label>)}</fieldset>
            <Field label="Optional focus" hint={`${focus.length}/1,000 characters · Treated only as a user preference`}><textarea rows={4} maxLength={1000} value={focus} onChange={(event) => { setFocus(event.target.value); analysis.reset(); }} placeholder="Example: Explain the evidence gaps and give the owner a closure checklist."/></Field>
            <button className="primary-button w-full justify-center" type="submit" disabled={!selected || analysis.isPending}><Icon name="gravedigger"/>{analysis.isPending ? 'Grounding response…' : 'Generate grounded analysis'}</button>
          </form>
          <div className="prompt-boundary"><p className="micro-label">Safety boundary</p><ul><li>Validated structured fields only</li><li>No tools or exploit automation</li><li>Explicit uncertainty</li><li>Attribution with timestamps</li></ul></div>
        </Panel>

        <section className="ai-output" aria-live="polite" aria-busy={analysis.isPending}>
          {result ? (
            <>
              <Panel className="ai-answer" labelledBy="ai-answer-title">
                <div className="ai-answer-meta"><DataModeBadge mode={analysis.data?.mode ?? result.dataMode}/><span><Icon name="database"/> {result.provider}</span><span><Icon name="clock"/> Generated {formatTimestamp(result.generatedAt)} UTC</span></div>
                <div className="ai-answer-title"><span className="ai-avatar" aria-hidden="true">†</span><div><p className="micro-label">Grounded response</p><h2 id="ai-answer-title">{result.title}</h2></div></div>
                <p className="ai-summary">{result.summary}</p>
                <div className="ai-sections">{result.sections.map((section, index) => <section key={section.heading}><h3><span className="ai-section-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>{section.heading}</h3><AnswerBody body={section.body}/></section>)}</div>
              </Panel>
              <div className="content-grid-two">
                <Panel labelledBy="checklist-title"><PanelHeader icon="check" eyebrow="Defensive action" title="Checklist"/><ol className="checklist" id="checklist-title">{result.checklist.map((item, index) => <li key={item}><span>{index + 1}</span><p>{item}</p></li>)}</ol></Panel>
                <Panel labelledBy="uncertainty-title"><PanelHeader icon="alert" eyebrow="Evidence boundary" title="Uncertainty & missing evidence"/><ul className="uncertainty-list" id="uncertainty-title">{result.uncertainty.map((item) => <li key={item}>{item}</li>)}</ul></Panel>
              </div>
              <Panel labelledBy="citations-title"><PanelHeader icon="database" eyebrow="Attribution" title="Grounding sources" detail="Every externally sourced statement must retain provenance and retrieval time."/><div className="citation-list" id="citations-title">{result.citations.map((citation) => <article key={citation.sourceRecordId}><span className="citation-index">SRC</span><div><strong>{citation.sourceName}</strong><p>{citation.sourceRecordId}</p></div><time dateTime={citation.retrievedAt}>Retrieved {formatTimestamp(citation.retrievedAt)} UTC</time></article>)}</div></Panel>
              {analysis.data?.notice ? <Notice title="Local deterministic provider used" tone="warning" icon="database">{analysis.data.notice}</Notice> : null}
            </>
          ) : (
            <Panel className="ai-empty"><EmptyState title="The Gravedigger is waiting" detail="Choose a record and output mode, then generate a grounded defensive analysis. The local fallback works without a network." icon="gravedigger"/><div className="ai-example-grid"><button type="button" onClick={() => { setMode('ANALYST'); setFocus('Explain CVSS, EPSS, KEV, and the priority breakdown.'); }}>Explain the risk signals <Icon name="arrow"/></button><button type="button" onClick={() => { setMode('REMEDIATION'); setFocus('Create a closure checklist with verification evidence.'); }}>Plan remediation <Icon name="arrow"/></button><button type="button" onClick={() => { setMode('EXECUTIVE'); setFocus('Summarize business impact and the decision needed.'); }}>Write an executive brief <Icon name="arrow"/></button></div></Panel>
          )}
        </section>
      </div>
    </>
  );
}
