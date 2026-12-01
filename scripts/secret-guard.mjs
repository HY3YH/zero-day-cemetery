#!/usr/bin/env node
// Secret guard for Zero-Day Cemetery. No dependencies.
//
//   node scripts/secret-guard.mjs --all    Scan every file Git would publish (tracked, staged,
//                                          or untracked but not ignored). Run it by hand before
//                                          publishing.
//   node scripts/secret-guard.mjs --hook   Kiro PreToolUse hook. Reads the hook JSON from stdin and
//                                          scans only when the pending shell command commits,
//                                          pushes, or creates a repository. Exit code 2 blocks it.
//
// Findings print file:line and the rule name, never the matched value.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { basename, extname } from 'node:path';

const RULES = [
  ['AWS access key ID', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/u],
  ['Private key block', /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/u],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/u],
  ['OpenAI-style API key', /\bsk-(?:proj-|live-)?[A-Za-z0-9_-]{32,}\b/u],
  ['Slack token', /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/u],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/u],
  ['Stripe live key', /\b(?:sk|rk)_live_[0-9A-Za-z]{20,}\b/u],
  ['Absolute home-directory path', /(?:\/Users|\/home)\/[A-Za-z0-9._-]+\//u],
];

const BINARY_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.webm', '.mp4', '.woff', '.woff2', '.ttf', '.zip', '.gz']);
const MAX_BYTES = 2 * 1024 * 1024;
const SELF = 'scripts/secret-guard.mjs';

function publishableFiles() {
  const output = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' });
  return [...new Set(output.split('\0').filter(Boolean))];
}

function scan() {
  const findings = [];
  let scanned = 0;
  for (const file of publishableFiles()) {
    const name = basename(file);
    if (/^\.env(?:\..+)?$/u.test(name) && name !== '.env.example') {
      findings.push(`${file}: environment file must not be published`);
      continue;
    }
    if (file === SELF || BINARY_EXTENSIONS.has(extname(file).toLowerCase())) continue;
    let size;
    try {
      size = statSync(file).size;
    } catch {
      continue; // Deleted in the working tree but still staged.
    }
    if (size > MAX_BYTES) continue;
    scanned += 1;
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, index) => {
      for (const [rule, pattern] of RULES) {
        if (pattern.test(line)) findings.push(`${file}:${index + 1}: ${rule}`);
      }
    });
  }
  return { findings, scanned };
}

function report({ findings, scanned }) {
  if (findings.length === 0) {
    console.log(`Secret guard: ${scanned} files scanned, no secrets or local paths found.`);
    return 0;
  }
  console.error(`Secret guard blocked publishing: ${findings.length} finding(s).`);
  for (const finding of findings.slice(0, 50)) console.error(`  ${finding}`);
  console.error('Remove the value (or the local path) before committing or pushing.');
  return 2;
}

const mode = process.argv[2] ?? '--all';
if (mode === '--hook') {
  let input = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => { input += chunk; });
  process.stdin.on('end', () => {
    const publishing = /\bgit\s+(?:-c\s+\S+\s+)*(?:commit|push)\b|\bgh\s+repo\s+create\b/u.test(input);
    process.exit(publishing ? report(scan()) : 0);
  });
} else {
  process.exit(report(scan()));
}
