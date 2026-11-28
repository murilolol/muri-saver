import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maskSecrets, stripSystemTags, escapeStrayHtml, sanitize, yamlQuote } from '../lib/sanitize.mjs';
import { maskSecrets as hookMaskSecrets } from '../hooks/muri-common.mjs';

test('masks common secret formats', () => {
  const out = maskSecrets([
    'anthropic sk-ant-api03-FAKEKEYFAKEKEYFAKEKEY123',
    'github ghp_FAKEFAKEFAKEFAKEFAKEFAKE1234',
    'aws AKIAABCDEFGHIJKLMNOP',
    'senha: hunter2hunter2',
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz123456',
  ].join('\n'));
  assert.match(out, /REDACTED:ANTHROPIC_KEY/);
  assert.match(out, /REDACTED:GITHUB_TOKEN/);
  assert.match(out, /REDACTED:AWS_ACCESS_KEY_ID/);
  assert.match(out, /REDACTED:PASSWORD/);
  assert.match(out, /REDACTED:BEARER_TOKEN/);
  assert.doesNotMatch(out, /FAKEKEYFAKEKEY|hunter2|AKIAABCDEFGHIJKLMNOP/);
});

// hooks/muri-common.mjs keeps its own copy of the list (hooks never import lib/).
for (const [name, mask] of [['lib', maskSecrets], ['hooks', hookMaskSecrets]]) {
  test(`${name}: masks generic key=value secrets but leaves token counts alone`, () => {
    for (const s of ['api_key=abcd1234efgh5678', 'export MY_SERVICE_TOKEN="zz9-plural-z-alpha"', 'client_secret: s3cr3tValue99', '"access_token": "ya29.abcdefgh"', '"password": "hunter2hunter2"',
      `export ${'A'.repeat(50)}_TOKEN=abcd1234efgh5678`, '{\\"api_key\\": \\"abcd1234efgh5678\\"}', 'Authorization: Basic abcd1234efgh5678==']) {
      assert.match(mask(s), /REDACTED:(SECRET|PASSWORD)/, s);
      assert.doesNotMatch(mask(s), /abcd1234|zz9-plural|s3cr3t|ya29|hunter2/, s);
    }
    assert.equal(mask('GITHUB_TOKEN=ghp_FAKEFAKEFAKEFAKEFAKEFAKE1234'), 'GITHUB_TOKEN=[REDACTED:GITHUB_TOKEN]');
    assert.equal(mask('export MY_TOKEN="zz9-plural-z-alpha"'), 'export MY_TOKEN="[REDACTED:SECRET]"');
    for (const s of ['max_tokens=128000000', 'max_token=128000000', 'input_tokens: 123456789', 'token: curto', 'tokenizer=whatever123',
      'const token = getAuthToken();']) assert.equal(mask(s), s);
  });
}

for (const [name, mask] of [['lib', maskSecrets], ['hooks', hookMaskSecrets]]) {
  test(`${name}: masks gitlab, stripe, npm, bare Google AQ. keys and URL passwords`, () => {
    const tok = (n) => 'Ab1Cd2Ef3Gh4Ij5Kl6Mn7Op8Qr9St0Uv1Wx2Yz3'.slice(0, n);
    for (const [s, label, leak] of [
      [`glpat-${tok(24)}`, 'GITLAB_TOKEN', 'Ab1Cd2'],
      [`whsec_${tok(30)}`, 'STRIPE_WEBHOOK_SECRET', 'Ab1Cd2'],
      [`sk_live_${tok(30)}`, 'STRIPE_KEY', 'Ab1Cd2'],
      [`rk_live_${tok(30)}`, 'STRIPE_KEY', 'Ab1Cd2'],
      [`npm_${tok(36)}`, 'NPM_TOKEN', 'Ab1Cd2'],
      [`colei AQ.${tok(40)} aqui`, 'GOOGLE_API_KEY', 'Ab1Cd2'],
    ]) {
      assert.match(mask(s), new RegExp(`REDACTED:${label}`), s);
      assert.doesNotMatch(mask(s), new RegExp(leak), s);
    }
    assert.equal(mask('DATABASE_URL=postgres://app:s3nh4Forte@db.local:5432/x'), 'DATABASE_URL=postgres://app:[REDACTED:URL_PASSWORD]@db.local:5432/x');
    assert.equal(mask('REDIS_URL=redis://:s3cr3t@localhost:6379'), 'REDIS_URL=redis://:[REDACTED:URL_PASSWORD]@localhost:6379');
    assert.equal(mask('git clone https://ghp_FAKEFAKEFAKEFAKEFAKEFAKE1234@github.com/o/r'), 'git clone https://[REDACTED:GITHUB_TOKEN]@github.com/o/r');
    assert.equal(mask(`whsec_${tok(21)}+vw/xyz=`), '[REDACTED:STRIPE_WEBHOOK_SECRET]', 'whsec em base64 (Svix) inteiro');
    for (const s of ['npm_config_cache=/tmp/x', 'npm_package_name', `npm_${tok(20)}`, 'pk_live_abcdefghijklmnopqrstuv', 'sk_test_abcdefghijklmnopqrstuv',
      'https://example.com:8080/a@b', 'ssh://git@github.com/x/y.git', 'https://user@host.com/p', 'MAQ.Foo', 'AQ.curto']) assert.equal(mask(s), s);
  });
}

test('drops metadata blocks but keeps the text inside USER_REQUEST', () => {
  const out = stripSystemTags('<USER_REQUEST>\nfaz X\n</USER_REQUEST>\n<ADDITIONAL_METADATA>cursor on line 1</ADDITIONAL_METADATA>');
  assert.equal(out, 'faz X');
});

test('wraps stray HTML/JSX in inline code so Obsidian never renders it', () => {
  assert.equal(escapeStrayHtml('clique <button>aqui</button>'), 'clique `<button>`aqui`</button>`');
});

test('sanitize applies all passes in order', () => {
  const out = sanitize('<USER_REQUEST>token sk-ant-api03-FAKEKEYFAKEKEYFAKEKEY123 <div>x</div></USER_REQUEST>');
  assert.equal(out, 'token [REDACTED:ANTHROPIC_KEY] `<div>`x`</div>`');
});

test('yamlQuote escapes quotes, backslashes and newlines', () => {
  assert.equal(yamlQuote('a: "b"\nc\\d'), '"a: \\"b\\" c\\\\d"');
});
