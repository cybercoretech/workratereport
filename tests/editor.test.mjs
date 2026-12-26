// Markdown in forum posts, and the post editor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = () => { const module = { exports: {} }; new Function('module', readFileSync('public/js/forum.js', 'utf8'))(module); return module.exports; };
const { format, mark } = load();
const p = (s) => `<p>${s}</p>`;

test('bold, italic, strike and code', () => {
  assert.equal(format('**Bret** and *Owen* and _Davey_ and ~~Jim~~'), p('<strong>Bret</strong> and <em>Owen</em> and <em>Davey</em> and <s>Jim</s>'));
  assert.equal(format('***both***'), p('<strong><em>both</em></strong>'));
  assert.equal(format('**a *b* c**'), p('<strong>a <em>b</em> c</strong>'));
  assert.equal(format('`**not bold** <b>`'), p('<code>**not bold** &lt;b&gt;</code>'));
  assert.equal(format('\\*plain\\*'), p('*plain*'));
});

test('star ratings, sums and names with underscores stay as typed', () => {
  for (const s of ['*****', '***1/2 for the opener, ****1/4 for the main', 'I gave it **** and you gave it ***', '5 * 3 * 2', 'snake_case_name', '****']) assert.equal(format(s), p(s), s);
});

test('headings, lists, rules and code blocks', () => {
  assert.equal(format('# Card\n## Opener\nText'), '<h3>Card</h3><h4>Opener</h4><p>Text</p>');
  assert.equal(format('#1 contender'), p('#1 contender'));
  assert.equal(format('Picks:\n- Sting\n- **Vader**\n\nDone'), '<p>Picks:</p><ul><li>Sting</li><li><strong>Vader</strong></li></ul><p>Done</p>');
  assert.equal(format('1. One\n2. Two'), '<ol><li>One</li><li>Two</li></ol>');
  assert.equal(format('3. Three\n4. Four'), '<ol start="3"><li>Three</li><li>Four</li></ol>');
  assert.equal(format('a\n---\nb'), '<p>a</p><hr><p>b</p>');
  assert.equal(format('```\n**x** <i>\n\ny\n```'), '<pre><code>**x** &lt;i&gt;\n\ny</code></pre>');
  assert.equal(format('> **quoted**\nreply'), '<blockquote><strong>quoted</strong></blockquote><p>reply</p>');
});

test('named links work and can’t lie about where they go', () => {
  const rel = 'target="_blank" rel="nofollow ugc noopener noreferrer"';
  assert.equal(format('[the *match*](https://a.test/x_(y)?a=1&b=2)'), p(`<a href="https://a.test/x_(y)?a=1&amp;b=2" ${rel}>the <em>match</em></a>`));
  assert.equal(format('[https://bank.test](https://evil.test/)'), p(`<a href="https://evil.test/" ${rel}>https://evil.test/</a>`));
  assert.equal(format('[bank.test/login](https://evil.test/)'), p(`<a href="https://evil.test/" ${rel}>https://evil.test/</a>`));
  for (const s of ['[x](javascript:alert(1))', '[x](data:text/html,1)', '[x](//evil.test)', '[x](https://a.test/"onclick="y)', '**<img src=x onerror=1>**', '[<b>](https://a.test)', '# <script>', '- <svg onload=1>', '`<b>`']) {
    const h = format(s);
    assert.doesNotMatch(h, /href="(?!https:\/\/)|<(img|script|svg|b)\b|"\s*on\w+=/i, s);
  }
  assert.match(format('https://a.test/a_b_c and **https://b.test/**'), /href="https:\/\/a\.test\/a_b_c"[\s\S]*<strong><a href="https:\/\/b\.test\/"/);
});

test('spoilers hide everything inside them, formatting too', () => {
  assert.match(format('||**Bret** wins||'), /<span hidden><strong>Bret<\/strong> wins<\/span>/);
  assert.match(format('**a ||b** c||'), /<span hidden>b\*\* c<\/span>/);
});

test('long junk is handled quickly', () => {
  const t = Date.now();
  for (const s of ['*', '**a', '[', '[a](', '||', '_a ', '`', '> ', '~~a', '\\']) format(s.repeat(Math.floor(5000 / s.length)));
  assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`);
});

test('toolbar buttons wrap words and turn off again', () => {
  assert.deepEqual(mark('bold', 'Hi Bret!', 3, 7), { text: 'Hi **Bret**!', from: 5, to: 9 });
  assert.deepEqual(mark('bold', 'Hi **Bret**!', 5, 9), { text: 'Hi Bret!', from: 3, to: 7 });
  assert.equal(mark('italic', '', 0, 0).text, '*italic words*');
  assert.equal(mark('spoiler', 'He won', 3, 6).text, 'He ||won||');
  assert.deepEqual(mark('link', 'See this now', 4, 8), { text: 'See [this](https://) now', from: 11, to: 19 });
  assert.equal(mark('link', 'https://a.test', 0, 14).text, '[link words](https://a.test)');
  assert.equal(mark('list', 'a\nb', 0, 3).text, '- a\n- b');
  assert.equal(mark('list', '- a\n- b', 0, 7).text, 'a\nb');
  assert.equal(mark('numbers', 'x\na\nb', 2, 5).text, 'x\n1. a\n2. b');
  assert.equal(mark('quote', 'one', 1, 1).text, '> one');
  assert.equal(mark('heading', 'Title', 0, 0).text, '## Title');
});

test('people are asked to credit pictures, in the rules and as they add one', () => {
  const rules = readFileSync('dist/forum/rules/index.html', 'utf8'), js = readFileSync('public/js/forum.js', 'utf8');
  assert.match(rules, /Say who took it/); assert.match(rules, /If the owner asks, we take it down/);
  assert.match(js, /Added\. Describe it for people who can’t see it, and say below it who took it\./);
  assert.match(js, /Pictures from a web search usually belong to someone/);
});
