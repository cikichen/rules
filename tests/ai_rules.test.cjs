const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const yaml = require('js-yaml');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const supplement = read('clash/OtherAI.list').split(/\r?\n/)
  .filter(line => line && !line.startsWith('#'));

function matches(rule, host) {
  const [type, value] = rule.split(',');
  return type === 'DOMAIN' ? host === value
    : type === 'DOMAIN-SUFFIX' && (host === value || host.endsWith(`.${value}`));
}

const serviceDomains = ['chatgpt.site', 'chatgpt.com', 'openai.com', 'claude.com',
  'claudeusercontent.com', 'notebooklm.google.com', 'jules.google.com', 'augmentcode.com',
  'cursor.com', 'cursorapi.com', 'windsurf.com', 'codeium.com', 'grok.com', 'grok.x.com',
  'perplexity.ai', 'perplexity.com', 'pplx.ai', 'poe.com'];

test('AI 补充覆盖服务及子域名，同时排除相似域名和通用基础服务', () => {
  for (const domain of serviceDomains) {
    for (const host of [domain, `api.${domain}`]) {
      assert.ok(supplement.some(rule => matches(rule, host)), host);
    }
    for (const host of [`not${domain}`, `${domain}.example.org`]) {
      assert.ok(!supplement.some(rule => matches(rule, host)), host);
    }
  }
  for (const host of ['unrelated.ai', 'mail.example.com', 'x.com', 'google.com',
    'googleapis.com', 'livekit.cloud', 'vimeo.com', 'vimeocdn.com', 'hcaptcha.com',
    'akamaized.com', 'identrust.com', 'opera-api.com']) {
    assert.ok(!supplement.some(rule => matches(rule, host)), host);
  }
  assert.ok(supplement.every(rule => rule.startsWith('DOMAIN-SUFFIX,')));
});

const configs = [
  ['Clash 精简', yaml.load(read('clash_config_slim.yaml')), '人工智能'],
  ['Shadowrocket', {
    rules: read('shadowrocket_slim.conf').split('[Rule]')[1].split('[Host]')[0]
      .split(/\r?\n/).filter(line => line && !line.startsWith('#'))
  }, '人工智能'],
  ['ACL4SSR', {
    rules: read('ACL4SSR_WithChinaIp_WithGFW.ini').split(/\r?\n/)
      .filter(line => line.startsWith('ruleset=')).map(line => {
        const [, target, rule] = line.match(/^ruleset=([^,]+),(.*)$/);
        return rule.startsWith('[]') ? `${rule.slice(2)},${target}` : `RULE-SET,${rule},${target}`;
      })
  }, '🤖 人工智能']
];
for (const file of ['convert_clash_reference.js', 'convert_auto.js']) {
  for (const compact of [true, false]) {
    const context = vm.createContext({ $arguments: { compact }, console, structuredClone });
    vm.runInContext(read(file), context, { filename: file });
    configs.push([`${file} compact=${compact}`, context.main({ proxies: [] }), '人工智能']);
  }
}

for (const [name, config, target] of configs) {
  test(`${name}：上游未收录时命中 chatgpt.site，补充清单早于国内兜底`, () => {
    const { rules } = config;
    const explicit = `DOMAIN-SUFFIX,chatgpt.site,${target}`;
    assert.equal(rules.filter(rule => rule === explicit).length, 1);
    const references = rules.filter(rule => rule.startsWith('RULE-SET,OtherAI,')
      || rule.includes('/clash/OtherAI.list,'));
    assert.equal(references.length, 1);
    assert.equal(references[0].split(',').at(-1), target);
    if (config['rule-providers']) {
      const provider = config['rule-providers'].OtherAI;
      assert.equal(provider.behavior, 'classical');
      assert.equal(provider.format, 'text');
      assert.ok(provider.url.endsWith('/cikichen/rules/refs/heads/main/clash/OtherAI.list'));
    }
    const domestic = rules.findIndex(rule => /^(GEOIP|GEOSITE),CN,/.test(rule));
    assert.ok(domestic >= 0);
    assert.ok(rules.indexOf(explicit) < domestic);
    assert.ok(rules.indexOf(references[0]) < domestic);

    // 模拟外部 AI / GeoSite 没有收录：只加载本仓库补充清单，未命中即落国内兜底。
    const expanded = rules.flatMap(rule => rule === references[0]
      ? supplement.map(entry => `${entry},${target}`) : [rule]);
    for (const domain of serviceDomains) {
      for (const host of [domain, `api.${domain}`]) {
        const first = expanded.find(rule => matches(rule, host) || /^(GEOIP|GEOSITE),CN,/.test(rule));
        assert.equal(first?.split(',').at(-1), target, host);
      }
    }
    // 即使补充清单仍是旧缓存，显式规则也能单独覆盖此次报告的域名。
    for (const host of ['chatgpt.site', 'api.chatgpt.site']) {
      assert.equal(rules.find(rule => matches(rule, host)), explicit, host);
    }
  });
}

test('独立 AI 覆写将 chatgpt.site 及子域名送入 ChatGPT 组，保留 Claude 更新例外', () => {
  const context = vm.createContext({});
  vm.runInContext(read('AI分流覆写.js'), context);
  const config = context.main({
    'proxy-groups': [{ name: '旧 ChatGPT', type: 'select', proxies: ['DIRECT'] }],
    rules: ['DOMAIN-SUFFIX,chatgpt.com,旧 ChatGPT', 'MATCH,DIRECT']
  });
  for (const host of ['chatgpt.site', 'api.chatgpt.site']) {
    const first = config.rules.find(rule => matches(rule, host) || rule.startsWith('MATCH,'));
    assert.equal(first, 'DOMAIN-SUFFIX,chatgpt.site,🤖 ChatGPT');
  }
  assert.equal(config.rules.find(rule => matches(rule, 'downloads.claude.ai')),
    'DOMAIN-SUFFIX,downloads.claude.ai,📥 Claude更新');
});
