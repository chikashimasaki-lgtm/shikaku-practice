// 公開している問題集が壊れていないこと、非公開にすべき情報が入っていないことを確かめる。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const DIRS = fs.readdirSync(ROOT, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, d.name, 'index.html'))).map((d) => d.name);
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// ページの中の「const 名前 = 値;」の行を読む
function constant(html, name) {
  const m = html.match(new RegExp(`^\\s*const ${name} = (.*?);[ \\t]*(?://.*)?$`, 'm'));
  assert.ok(m, `${name} がない`);
  return vm.runInNewContext(`(${m[1]})`);
}

test('問題集がある', () => assert.ok(DIRS.length >= 10, DIRS.join()));

test('トップページから全問題集へ行ける', () => {
  const links = [...read('index.html').matchAll(/href="\.\/([^"/]+)\/"/g)].map((m) => m[1]);
  assert.deepStrictEqual([...links].sort(), [...DIRS].sort());
});

for (const dir of DIRS) {
  const html = read(`${dir}/index.html`);

  test(`${dir}: 問題の形がそろっている`, () => {
    const questions = constant(html, 'QUESTIONS');
    const chapters = constant(html, 'CHAPTERS');
    assert.ok(questions.length > 0);
    assert.strictEqual(new Set(questions.map((q) => q.id)).size, questions.length, '番号の重複');
    for (const q of questions) {
      assert.ok(q.stem && q.stem.trim(), `${q.id}: 問題文がない`);
      assert.strictEqual(q.options.length, 4, `${q.id}: 選択肢が4つでない`);
      assert.strictEqual(new Set(q.options).size, 4, `${q.id}: 同じ選択肢がある`);
      assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < 4, `${q.id}: 正解の番号`);
      assert.strictEqual(q.explanations.length, 4, `${q.id}: 解説が4つでない`);
      assert.ok(q.chapterIndex >= 0 && q.chapterIndex < chapters.length, `${q.id}: 章の番号`);
    }
  });

  test(`${dir}: プログラムに書き間違いがない`, () => {
    for (const [, s] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new vm.Script(s));
  });

  test(`${dir}: 公開版の約束（裏側につながない・検索に載せない・メールアドレスなし）`, () => {
    assert.strictEqual(constant(html, 'GAS_WEBAPP_URL'), '');
    assert.match(html, /<meta[^>]+noindex/);
    assert.doesNotMatch(html, /https:\/\/script\.google\.com\/macros/);
    assert.doesNotMatch(html, /[A-Za-z0-9._%+-]+@(gmail\.com|nttcom\.co\.jp|yahoo\.co\.jp)/);
  });
}
