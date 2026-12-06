import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPinyinDisplay,
  lookupPinyinCandidates,
  segmentPinyin,
} from './pinyinEngine';

test('segments multi-syllable pinyin strings accurately', () => {
  assert.deepEqual(segmentPinyin('nihao'), ['ni', 'hao']);
  assert.deepEqual(segmentPinyin('daziji'), ['da', 'zi', 'ji']);
  assert.deepEqual(segmentPinyin('xiaohongshu'), ['xiao', 'hong', 'shu']);
  assert.equal(formatPinyinDisplay('nihao'), "ni'hao");
});

test('resolves exact multi-syllable Chinese phrases first', () => {
  const nihao = lookupPinyinCandidates('nihao');
  assert.equal(nihao[0].text, '你好');
  assert.equal(nihao[0].consumedLength, 5);

  const xhs = lookupPinyinCandidates('xiaohongshu');
  assert.equal(xhs[0].text, '小红书');

  const dzj = lookupPinyinCandidates('daziji');
  assert.equal(dzj[0].text, '打字机');
});

test('composes arbitrary multi-syllable Chinese sentences via greedy segmentation', () => {
  const candidates = lookupPinyinCandidates('jintiankuaile');
  assert.ok(
    candidates.some((c) => c.text === '今天快乐'),
    'Should compose 今天快乐 from jintian + kuaile'
  );
});

test('provides single-syllable and prefix fallback candidates', () => {
  const wo = lookupPinyinCandidates('wo');
  assert.equal(wo[0].text, '我');

  const prefixZh = lookupPinyinCandidates('zh');
  assert.ok(prefixZh.length > 0, 'Prefix zh should return Chinese candidates');
});
