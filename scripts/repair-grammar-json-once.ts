// scripts/repair-grammar-json-once.ts
import fs from 'fs';

type StageKey = 'JH' | 'SH';
type Raw = any;

const INPUT = 'app/reading-links/_logic/grammar_rules_compiled.json';
const BACKUP = 'app/reading-links/_logic/grammar_rules_compiled.backup.json';

const readJson = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8'));
const writeJson = (p: string, obj: any) => fs.writeFileSync(p, JSON.stringify(obj, null, 2), 'utf8');

const pickText = (...cands: any[]) => {
  for (const c of cands) if (typeof c === 'string' && c.trim()) return c.trim();
  return '';
};
const slugify = (s: string) =>
  s.toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-:]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

function gradeToStage(grade?: string): StageKey {
  // 目前 7~9 年級都視為 JH（依你的驗證器需求）；若未來有 SH，這裡再分流
  return 'JH';
}

function normalize(root: Raw) {
  // metadata
  if (typeof root.version !== 'number') root.version = 1;
  if (!root.generatedAt || isNaN(Date.parse(root.generatedAt))) root.generatedAt = new Date().toISOString();

  // stages 形狀
  const stages: any[] = Array.isArray(root?.stages)
    ? root.stages
    : (Array.isArray(root?.stages?.items) ? root.stages.items : []);

  if (!Array.isArray(stages)) throw new Error('stages must be an array');

  // 允許舊形：[{grade, semester, units:[{learning_goals, grammar_points}...]}]
  // 轉為新形：[{ stage:'JH'|'SH', key:'G7-S1', label:'G7 S1', goals:[...], grammar_points:[...] }]
  const outStages: any[] = [];
  for (const s of stages) {
    if (s.stage && s.goals && s.grammar_points) {
      // 已是新形
      outStages.push(s);
      continue;
    }

    const grade: string = s.grade ?? '';
    const sem: string = s.semester ?? '';
    const stage: StageKey = gradeToStage(grade);

    const key = [grade || 'G?', sem || '?'].join('-');
    const label = [grade || 'Grade ?', sem ? `S${sem}` : 'Sem ?'].join(' ');

    const goals: any[] = [];
    const gps: any[] = [];
    const units: any[] = Array.isArray(s.units) ? s.units : [];

    for (const u of units) {
      // goals
      if (Array.isArray(u.learning_goals)) {
        for (const g of u.learning_goals) {
          const title = pickText(g.title, g.name, g.label, g.key);
          const content = pickText(g.content, g.desc, g.description, g.detail, g.explain);
          if (title || content) goals.push({ title: title || content.slice(0, 40), content });
        }
      }
      // grammar_points
      if (Array.isArray(u.grammar_points)) {
        for (const gp of u.grammar_points) gps.push(gp);
      }
    }

    outStages.push({
      stage,
      key,
      label,
      goals,
      grammar_points: gps,
    });
  }

  // 第二輪：正規化每個 stage 的 goals / grammar_points
  for (const s of outStages) {
    if (!Array.isArray(s.goals)) s.goals = [];
    if (!Array.isArray(s.grammar_points)) s.grammar_points = [];

    // goals：收斂欄位
    s.goals = s.goals.map((g: any, i: number) => {
      const title = pickText(g.title, g.name, g.label, g.key) || `Goal ${i + 1}`;
      const content = pickText(g.content, g.desc, g.description, g.detail, g.explain);
      return { title, content };
    });

    // grammar_points：補 rule_id/label/category/explanation + 去重
    const seen = new Set<string>();
    s.grammar_points = s.grammar_points.map((gp: any, idx: number) => {
      const obj = (gp && typeof gp === 'object') ? gp : { label: String(gp ?? '') };

      let label = pickText(
        obj.label, obj.pattern, obj.rule, obj.title, obj.form,
        obj.example, obj.detail, obj.prompt, obj.text
      );
      if (!label) label = `Unknown Grammar Point ${idx + 1}`;

      let category = pickText(obj.category, obj.type);
      if (!category) category = 'Other';

      const explanation = pickText(obj.explain, obj.explanation, obj.detail) || undefined;

      let ruleId = pickText(obj.rule_id, obj.ruleId, obj.id, obj.key);
      if (!ruleId) ruleId = slugify(`${category}:${label}`);
      else ruleId = slugify(ruleId);

      let unique = ruleId;
      let n = 2;
      while (seen.has(unique)) unique = `${ruleId}-${n++}`;
      seen.add(unique);

      return {
        ...obj,
        rule_id: unique,
        label,
        category,
        ...(explanation ? { explanation } : {}),
      };
    });
  }

  root.stages = outStages;
  return root;
}

function main() {
  if (!fs.existsSync(INPUT)) throw new Error(`找不到檔案：${INPUT}`);
  fs.copyFileSync(INPUT, BACKUP);

  const data = readJson(INPUT);
  const normalized = normalize(data);
  writeJson(INPUT, normalized);

  console.log('已修補並寫回：', INPUT);
  console.log('備份於：', BACKUP);
}

main();
