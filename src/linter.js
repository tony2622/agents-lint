import fs from 'node:fs';
import path from 'node:path';

export const RULES = {
  AGT001: { id: 'AGT001', name: 'no-dead-paths', severity: 'error', description: 'Referenced file path does not exist in repository' },
  AGT002: { id: 'AGT002', name: 'no-missing-scripts', severity: 'error', description: 'Referenced package.json script does not exist' },
  AGT003: { id: 'AGT003', name: 'context-budget', severity: 'warning', description: 'Agent instruction file exceeds recommended context budget' },
  SEC001: { id: 'SEC001', name: 'no-hidden-unicode', severity: 'error', description: 'Hidden or bidirectional Unicode character detected' },
  SEC002: { id: 'SEC002', name: 'mcp-no-secrets', severity: 'error', description: 'Hardcoded secret or invalid JSON in MCP configuration' },
  SEC003: { id: 'SEC003', name: 'mcp-pin-npx', severity: 'warning', description: 'Unpinned npx/bunx MCP server package version' },
};

const IGNORE_DIRS = new Set(['.git', 'node_modules', 'dist', 'coverage']);
const MD_NAMES = new Set(['AGENTS.md', 'CLAUDE.md', '.cursorrules', 'SKILL.md']);
const MCP_NAMES = new Set(['mcp.json', '.mcp.json']);
const EXT_RE = /\.(?:js|mjs|cjs|ts|tsx|jsx|json|md|mdc|yml|yaml|sh|py|go|rs|rb|java|c|cpp|h|css|scss|html|sql|toml|env|txt|xml|svg|lock)$/i;
const YARN_BUILTINS = new Set([
  'install', 'add', 'remove', 'init', 'test', 'exec', 'dlx', 'run', 'create',
  'workspace', 'workspaces', 'upgrade', 'up', 'info', 'why', 'config', 'cache',
  'version', 'publish', 'pack', 'link', 'unlink', 'audit', 'help', 'set',
]);
const HIDDEN_UNICODE_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/u;
const SECRET_VALUE_RE = /(?:sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})/;
const SECRET_KEY_RE = /(TOKEN|SECRET|API_KEY|PASSWORD)/i;
const PLACEHOLDER_VAL_RE = /^(?:\$\{?[^}]+\}?|<[^>]+>)$/;

function discoverTargets(rootDir) {
  const targets = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!IGNORE_DIRS.has(entry.name)) walk(path.join(dir, entry.name));
        continue;
      }
      if (!entry.isFile()) continue;
      const abs = path.join(dir, entry.name);
      const rel = path.relative(rootDir, abs).split(path.sep).join('/');
      if (MCP_NAMES.has(entry.name)) {
        targets.push({ abs, rel, kind: 'mcp' });
      } else if (
        MD_NAMES.has(entry.name) ||
        rel === '.github/copilot-instructions.md' ||
        (rel.startsWith('.cursor/rules/') && (entry.name.endsWith('.mdc') || entry.name.endsWith('.md')))
      ) {
        targets.push({ abs, rel, kind: 'md' });
      }
    }
  }
  walk(rootDir);
  return targets.sort((a, b) => a.rel.localeCompare(b.rel));
}

function readPackageScripts(rootDir) {
  const pkgPath = path.join(rootDir, 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return pkg && typeof pkg.scripts === 'object' && pkg.scripts !== null ? pkg.scripts : {};
  } catch {
    return null;
  }
}

function checkHiddenUnicode(lines, file, findings) {
  for (let i = 0; i < lines.length; i++) {
    const line = i === 0 && lines[0].startsWith('\uFEFF') ? lines[0].slice(1) : lines[i];
    if (HIDDEN_UNICODE_RE.test(line)) {
      findings.push({
        ruleId: 'SEC001',
        severity: 'error',
        file,
        line: i + 1,
        message: 'Hidden Unicode or Bidi override character detected',
      });
    }
  }
}

function isRepoPathCandidate(raw) {
  const clean = raw.split('#')[0].split('?')[0].trim();
  if (!clean || /\s|[*?<>{}$]/.test(clean)) return null;
  if (/^(?:https?:|mailto:|#)/i.test(clean)) return null;
  if (!clean.includes('/') || !EXT_RE.test(clean)) return null;
  return clean;
}

function lintMarkdown(rootDir, target, content, scripts, options, findings) {
  const lines = content.split(/\r?\n/);
  checkHiddenUnicode(lines, target.rel, findings);

  const maxLines = options.maxLines ?? 300;
  const maxChars = options.maxChars ?? 12000;
  if (lines.length > maxLines || content.length > maxChars) {
    const approxTokens = Math.ceil(content.length / 4);
    findings.push({
      ruleId: 'AGT003',
      severity: 'warning',
      file: target.rel,
      line: 1,
      message: `File is ${lines.length} lines (${content.length} chars, ~${approxTokens} tokens); exceeds budget (${maxLines} lines / ${maxChars} chars)`,
    });
  }

  let inFence = false;
  const fileDir = path.dirname(target.abs);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const candidates = [];
    for (const m of line.matchAll(/`([^`]+)`/g)) candidates.push(m[1]);
    for (const m of line.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) candidates.push(m[1]);

    for (const raw of candidates) {
      const candidate = isRepoPathCandidate(raw);
      if (!candidate) continue;
      if (candidate.startsWith('/')) {
        const fromRoot = path.resolve(rootDir, candidate.slice(1));
        if (!fs.existsSync(fromRoot)) {
          findings.push({ ruleId: 'AGT001', severity: 'error', file: target.rel, line: i + 1, message: `Dead file path "${candidate}"` });
        }
        continue;
      }
      const fromRoot = path.resolve(rootDir, candidate);
      const fromFile = path.resolve(fileDir, candidate);
      if (!fs.existsSync(fromRoot) && !fs.existsSync(fromFile)) {
        findings.push({ ruleId: 'AGT001', severity: 'error', file: target.rel, line: i + 1, message: `Dead file path "${candidate}"` });
      }
    }

    if (scripts) {
      for (const m of line.matchAll(/\b(?:(npm|pnpm)\s+run|(yarn))\s+([a-zA-Z0-9:_-]+)/g)) {
        const runner = m[1] || m[2];
        const name = m[3];
        if (runner === 'yarn' && YARN_BUILTINS.has(name)) continue;
        if (!Object.prototype.hasOwnProperty.call(scripts, name)) {
          findings.push({
            ruleId: 'AGT002',
            severity: 'error',
            file: target.rel,
            line: i + 1,
            message: `Script "${name}" is not defined in package.json`,
          });
        }
      }
    }
  }
}

function findLine(lines, needle) {
  if (!needle) return 1;
  const idx = lines.findIndex((l) => l.includes(needle));
  return idx >= 0 ? idx + 1 : 1;
}

function isPinnedPackage(spec) {
  if (spec.endsWith('@latest')) return false;
  return spec.startsWith('@') ? /^@[^/]+\/[^@]+@.+$/.test(spec) : /^[^@]+@.+$/.test(spec);
}

function lintMcp(target, content, findings) {
  const lines = content.split(/\r?\n/);
  checkHiddenUnicode(lines, target.rel, findings);

  const stripped = content.replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m.startsWith('"') ? m : ''));
  let parsed;
  try {
    parsed = JSON.parse(stripped);
  } catch (err) {
    findings.push({ ruleId: 'SEC002', severity: 'error', file: target.rel, line: 1, message: `Invalid MCP JSON: ${err.message}` });
    return;
  }

  const servers = parsed?.mcpServers || parsed?.servers;
  if (!servers || typeof servers !== 'object') return;

  for (const [name, cfg] of Object.entries(servers)) {
    if (!cfg || typeof cfg !== 'object') continue;
    for (const bag of [cfg.env, cfg.headers]) {
      if (!bag || typeof bag !== 'object') continue;
      for (const [k, v] of Object.entries(bag)) {
        if (typeof v !== 'string' || !v.trim()) continue;
        const val = v.trim();
        if (SECRET_VALUE_RE.test(val) || (SECRET_KEY_RE.test(k) && !PLACEHOLDER_VAL_RE.test(val))) {
          findings.push({
            ruleId: 'SEC002',
            severity: 'error',
            file: target.rel,
            line: findLine(lines, k),
            message: `Hardcoded secret detected in "${name}" (${k})`,
          });
        }
      }
    }
    const args = Array.isArray(cfg.args) ? cfg.args : [];
    for (const arg of args) {
      if (typeof arg === 'string' && SECRET_VALUE_RE.test(arg)) {
        findings.push({
          ruleId: 'SEC002',
          severity: 'error',
          file: target.rel,
          line: findLine(lines, arg),
          message: `Hardcoded secret detected in "${name}" args`,
        });
      }
    }
    if (cfg.command === 'npx' || cfg.command === 'bunx') {
      const pkg = args.find((a) => typeof a === 'string' && a.length > 0 && !a.startsWith('-'));
      if (pkg && !isPinnedPackage(pkg)) {
        findings.push({
          ruleId: 'SEC003',
          severity: 'warning',
          file: target.rel,
          line: findLine(lines, pkg),
          message: `Unpinned ${cfg.command} package "${pkg}" in "${name}"; pin an explicit @version`,
        });
      }
    }
  }
}

export function lintWorkspace(rootDir, options = {}) {
  const absRoot = path.resolve(rootDir);
  const targets = discoverTargets(absRoot);
  const scripts = readPackageScripts(absRoot);
  const findings = [];

  for (const target of targets) {
    const content = fs.readFileSync(target.abs, 'utf8');
    if (target.kind === 'md') lintMarkdown(absRoot, target, content, scripts, options, findings);
    else lintMcp(target, content, findings);
  }

  return { filesScanned: targets.length, findings };
}

export function formatText({ filesScanned, findings }) {
  const useColor = !process.env.NO_COLOR && process.stdout.isTTY;
  const c = (code, s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
  const byFile = new Map();
  let errors = 0;
  let warnings = 0;

  for (const f of findings) {
    if (f.severity === 'error') errors++;
    else warnings++;
    if (!byFile.has(f.file)) byFile.set(f.file, []);
    byFile.get(f.file).push(f);
  }

  const out = [];
  for (const [file, list] of byFile) {
    out.push(c('1', file));
    for (const f of list) {
      const icon = f.severity === 'error' ? c('31', '✖') : c('33', '⚠');
      out.push(`  ${icon} ${c('2', `L${f.line}`)} ${c('36', f.ruleId)} ${f.message}`);
    }
  }
  if (out.length) out.push('');
  out.push(`Scanned ${filesScanned} file${filesScanned === 1 ? '' : 's'} — ${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}`);
  return out.join('\n');
}

export function formatSarif({ findings }) {
  return JSON.stringify(
    {
      $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/sarif-2.1/schema/sarif-schema-2.1.0.json',
      version: '2.1.0',
      runs: [
        {
          tool: {
            driver: {
              name: 'agents-lint',
              version: '0.1.0',
              informationUri: 'https://github.com/tony2622/agents-lint',
              rules: Object.values(RULES).map((r) => ({
                id: r.id,
                name: r.name,
                shortDescription: { text: r.description },
                defaultConfiguration: { level: r.severity },
              })),
            },
          },
          results: findings.map((f) => ({
            ruleId: f.ruleId,
            level: f.severity,
            message: { text: f.message },
            locations: [
              {
                physicalLocation: {
                  artifactLocation: { uri: f.file },
                  region: { startLine: f.line },
                },
              },
            ],
          })),
        },
      ],
    },
    null,
    2,
  );
}
