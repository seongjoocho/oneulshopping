#!/usr/bin/env node
// 오늘의쇼핑 v1.3 최초 배포용 — 현재 feed.json 에 직전 스냅샷 기준 '급상승'(rd) · prevAt 를 채워 다시 저장한다.
// 수집기(collect.mjs)가 다음 실행부터 같은 계산을 자동으로 하므로, 이 스크립트는 한 번만 쓰면 된다.
//
// 사용:
//   git show <직전 커밋>:app/data/feed.json > /tmp/prev_feed.json
//   node collector/backfill.mjs /tmp/prev_feed.json [현재 feed.json 경로(기본 app/data/feed.json · 그 자리에 다시 씀)]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeFeed, encodeFeed } from './collect.mjs';
import { attachRankDeltas } from './ranking.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_OUT = path.resolve(__dirname, '../app/data/feed.json');

const prevPath = process.argv[2];
if (!prevPath) {
  console.error('사용: node collector/backfill.mjs <직전 feed.json 경로> [현재 feed.json 경로]');
  process.exit(1);
}
const outPath = process.argv[3] ? path.resolve(process.argv[3]) : DEFAULT_OUT;

const cur = decodeFeed(JSON.parse(fs.readFileSync(outPath, 'utf8')));
const prev = decodeFeed(JSON.parse(fs.readFileSync(prevPath, 'utf8')));
if (!cur || !Array.isArray(cur.products) || !prev || !Array.isArray(prev.products)) {
  console.error('feed.json 형식을 읽지 못했어요');
  process.exit(1);
}

const siteTotals = new Map((cur.sites || []).map((s) => [s.id, Number(s.count) || 0]));
const info = attachRankDeltas(cur.products, prev, siteTotals);
cur.prevAt = info.prevAt;
cur.version = '1.3.0';
fs.writeFileSync(outPath, JSON.stringify(encodeFeed(cur)));
const rose = cur.products.filter((p) => typeof p.rankDelta === 'number' && p.rankDelta >= 3).length;
console.log(`backfill: 비교 ${info.matched}건 · 신규 ${cur.products.length - info.matched}건 · ▲3 이상 ${rose}건 · prevAt ${info.prevAt ? new Date(info.prevAt).toISOString() : 'null'} → ${outPath} (${fs.statSync(outPath).size.toLocaleString()} bytes)`);
