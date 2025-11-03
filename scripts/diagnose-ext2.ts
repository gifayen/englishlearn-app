// scripts/diagnose-ext2.ts
// 用法：npx tsx scripts/diagnose-ext2.ts jhs g7 s1 unit-01-ext-2
import fs from 'node:fs';
import path from 'node:path';

// ====== 輔助：讀檔 ======
function readJson(p: string) {
  const s = fs.readFileSync(p, 'utf8');
  return JSON.parse(s);
}

// ====== 從 unit.json 抽出「主體教材文字」(不依賴你專案的 normalize) ======
type UnitData = {
  dialogues?: Record<string, { speaker: string; en: string; zh?: string }[]>;
  text?: { en?: string };
  reading?: { en?: string };
  [k: string]: any;
};

function getDialogueText(u: UnitData): string {
  if (!u?.dialogues) return '';
  const out: string[] = [];
  Object.values(u.dialogues).forEach(lines => lines.forEach(l => l?.en && out.push(l.en)));
  return out.join('\n').trim();
}
const getTextText = (u: UnitData) => (u?.text?.en ?? '').trim();
const getReadingText = (u: UnitData) => (u?.reading?.en ?? '').trim();

function pickMainText(u: UnitData | any): string {
  const bucket: string[] = [];
  // 直取三大主體
  if (u && typeof u === 'object') {
    bucket.push(getDialogueText(u as UnitData));
    bucket.push(getTextText(u as UnitData));
    bucket.push(getReadingText(u as UnitData));
  }
  // 兼容一些可能的結構
  if (u?.presentSections && typeof u.presentSections === 'object') {
    for (const [k, v] of Object.entries(u.presentSections)) {
      const kk = k.toLowerCase();
      if (!/(dialog|conver|text|reading|passage|main)/.test(kk)) continue;
      if (typeof (v as any)?.text === 'string') bucket.push((v as any).text);
      if (Array.isArray((v as any)?.texts)) bucket.push(...((v as any).texts as string[]));
      if (typeof (v as any)?.content === 'string') bucket.push((v as any).content);
    }
  }
  return Array.from(new Set(bucket.filter(Boolean))).join('\n');
}

// ====== 從 compiled JSON 建規則 (精簡版，與你程式邏輯一致) ======
type Stage = 'JH' | 'SH';
type Category = string;
type CompiledPoint = {
  rule_id: string;
  label: string;
  category?: Category;
  stage?: Stage;
  patterns?: string[];
  pattern?: string;
  explanation?: string;
  explain?: string;
};
type CompiledStage = {
  key: string;
  label: string;
  stage: Stage;
  goals?: any[];
  grammar_points: CompiledPoint[];
};
type CompiledFile = { version: number; generatedAt: string; stages: CompiledStage[]; };

const SAFE = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function compilePatternsToRegexes(patterns?: string[]): RegExp[] {
  if (!Array.isArray(patterns)) return [];
  const regs: RegExp[] = [];
  for (const raw of patterns) {
    const src = (raw ?? '').trim();
    if (!src) continue;
    const looksRegex = /[.*+?^${}()|[\]\\]/.test(src.replace(/\s/g, ''));
    if (looksRegex) {
      try { regs.push(new RegExp(src, 'i')); continue; } catch {}
    }
    let p = src;
    p = p.replace(/\bVpp\b/gi, '(?:\\w+ed|\\w+en|been|gone|done)');
    p = p.replace(/\bV-ed\b/gi, '\\w+ed');
    p = p.replace(/\bS\b/gi, '\\b\\w+\\b');
    p = p.replace(/\bV\b/gi, '\\b\\w+\\b');
    p = p.replace(/\bO\b/gi, '.+?');
    p = p.replace(/\bC\b/gi, '.+?');
    p = p.replace(/\bAdj\b/gi, '\\b\\w+\\b');
    p = p.replace(/\bAdv\b/gi, '\\b\\w+\\b');
    p = p.replace(/\b([A-Za-z]+)\/([A-Za-z]+)\b/g, '($1|$2)');
    p = p.replace(/\s*\+\s*/g, '\\s+');
    const keepers: string[] = [];
    let tmp = p.replace(/\((?:[^)]+)\)|\\s\+|\.\+\?|\\w\+\w*|\\b/g, (m) => { keepers.push(m); return `__K${keepers.length - 1}__`; });
    tmp = SAFE(tmp);
    tmp = tmp.replace(/__K(\d+)__/g, (_, i) => keepers[Number(i)]);
    try { regs.push(new RegExp(tmp, 'i')); }
    catch { regs.push(new RegExp(SAFE(src), 'i')); }
  }
  return regs;
}

function buildRules(compiled: CompiledFile) {
  const rules: { ruleId: string; label: string; category: Category; stage: Stage; regexes: RegExp[] }[] = [];
  for (const st of compiled.stages ?? []) {
    for (const gp of (st.grammar_points ?? [])) {
      const patt = gp.patterns ?? (gp.pattern ? [gp.pattern] : []);
      let rx = compilePatternsToRegexes(patt);
      if (!rx.length) {
        const seed = [gp.label, gp.explanation ?? gp.explain].filter(Boolean).join(' ').trim();
        if (seed) {
          try { rx = [new RegExp(SAFE(seed), 'i')]; } catch {}
        }
      }
      rules.push({
        ruleId: gp.rule_id || `r_${st.key}_${gp.label ?? 'no_label'}`,
        label: gp.label ?? 'Unnamed',
        category: gp.category ?? 'Other',
        stage: (gp.stage ?? st.stage) as Stage,
        regexes: rx,
      });
    }
  }
  return rules;
}

// ====== 主程式 ======
async function main() {
  const [level, grade, sem, unit] = process.argv.slice(2);
  if (!level || !grade || !sem || !unit) {
    console.error('用法：npx tsx scripts/diagnose-ext2.ts <level> <grade> <sem> <unit>');
    process.exit(1);
  }

  const root = path.join(process.cwd(), 'data', 'texts', level, grade, sem);
  const base = unit.replace(/-ext-\d+$/i, '');          // unit-01
  const extMatch = unit.match(/-ext-(\d+)$/i);
  const extNo = extMatch ? Number(extMatch[1]) : 0;

  const baseFile = path.join(root, base, 'unit.json');
  const extFile = extNo ? path.join(root, base, `unit-ext-${extNo}.json`) : null;

  if (!fs.existsSync(baseFile)) {
    console.error('❌ 找不到主檔：', baseFile);
    process.exit(1);
  }
  if (extNo && extFile && !fs.existsSync(extFile)) {
    console.warn('⚠️ 找不到 ext 檔（將只以主檔測）：', extFile);
  }

  const unitJson = readJson(extNo && extFile && fs.existsSync(extFile) ? extFile : baseFile);
  const mainText = pickMainText(unitJson);
  console.log('--- 主體教材文字長度 ---');
  console.log('chars =', mainText.length);
  console.log(mainText.slice(0, 200).replace(/\n/g, ' '), '...');

  const compiledPath = path.join(process.cwd(), 'app', 'reading-links', '_logic', 'grammar_rules_compiled.json');
  if (!fs.existsSync(compiledPath)) {
    console.error('❌ 找不到 grammar_rules_compiled.json：', compiledPath);
    process.exit(1);
  }
  const compiled = readJson(compiledPath) as CompiledFile;
  const rules = buildRules(compiled);

  const rulesWithRegex = rules.filter(r => r.regexes.length > 0).length;
  console.log('\n--- 規則統計 ---');
  console.log('rules total =', rules.length, ' | with regex =', rulesWithRegex);

  // 粗略比對
  let hit = 0;
  const buckets = new Map<string, number>();
  for (const r of rules) {
    for (const rx of r.regexes) {
      rx.lastIndex = 0;
      if (rx.test(mainText)) {
        hit++;
        buckets.set(r.label, (buckets.get(r.label) || 0) + 1);
        break;
      }
    }
  }
  console.log('命中規則數 =', hit);

  const top = Array.from(buckets.entries())
    .sort((a,b) => b[1]-a[1])
    .slice(0, 15)
    .map(([label, c]) => `• ${label} ×${c}`);
  console.log('\nTop 命中（最多 15 條）\n' + (top.join('\n') || '（無）'));
}

main().catch(e => { console.error(e); process.exit(1); });
