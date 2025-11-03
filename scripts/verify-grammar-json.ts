// scripts/verify-grammar-json.ts
import fs from 'fs';

const ALLOWED_CATS = new Set([
  'Tense','Modal','Voice','RelativeClause','NounClause','AdverbClause',
  'Conditional','Comparison','Gerund/Infinitive','Participle','Inversion',
  'Subjunctive','Article/Quantifier','Preposition','Linking/Patterns',
  'PhrasalVerb','Other'
]);

function fail(msg: string): never { throw new Error(msg); }

const file = process.argv[2];
if (!file) fail('Usage: tsx verify-grammar-json.ts <path-to-json>');

const raw = fs.readFileSync(file, 'utf-8');
const data = JSON.parse(raw);

if (typeof data.version !== 'number') fail('version must be a number');
if (typeof data.generatedAt !== 'string' || isNaN(Date.parse(data.generatedAt))) {
  fail('generatedAt must be a valid date string');
}
if (!Array.isArray(data.stages) || data.stages.length !== 6) {
  fail('stages must be an array of length 6 (G7_S1..G9_S2)');
}

const seenRuleIds = new Set<string>();
let totalGoals = 0;
let totalPoints = 0;

for (const s of data.stages) {
  if (!s?.key || !s?.label) fail(`stage missing key/label`);
  if (!['JH','SH'].includes(s.stage)) fail(`stage.stage must be JH or SH`);

  if (!Array.isArray(s.goals)) fail(`stage.goals must be array`);
  for (const g of s.goals) {
    if (!g?.id || !g?.label) fail(`goal missing id/label`);
  }
  totalGoals += s.goals.length;

  if (!Array.isArray(s.grammar_points)) fail(`stage.grammar_points must be array`);
  for (const p of s.grammar_points) {
    if (!p?.rule_id || !p?.label) fail(`grammar_point missing rule_id/label`);
    if (seenRuleIds.has(p.rule_id)) fail(`duplicate rule_id: ${p.rule_id}`);
    seenRuleIds.add(p.rule_id);

    if (p.category && !ALLOWED_CATS.has(p.category)) {
      fail(`invalid category: ${p.category}`);
    }
    if (p.stage && !['JH','SH'].includes(p.stage)) {
      fail(`invalid point.stage: ${p.stage}`);
    }
    if (!Array.isArray(p.patterns) || p.patterns.length === 0) {
      fail(`patterns must be a non-empty array at rule_id: ${p.rule_id}`);
    }
  }
  totalPoints += s.grammar_points.length;
}

console.log(`OK ✅  stages=6, goals=${totalGoals}, grammar_points=${totalPoints}, unique_rule_ids=${seenRuleIds.size}`);
