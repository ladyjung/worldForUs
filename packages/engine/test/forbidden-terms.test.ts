import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * 엔진에 세계관 고유 용어가 없는지 검사한다 (CLAUDE.md 절대 원칙 2, ADR-0002).
 *
 * - 대상: packages/engine/src/** (테스트와 픽스처는 제외)
 * - 주석도 검사한다. 예시가 필요하면 'stat_a', 'meter_a' 같은 중립 이름을 쓴다.
 * - 이 목록은 .claude/agents/rules-reviewer.md 의 예시 금지어와 맞춘다. 새 월드팩의 핵심 용어도 추가한다.
 */
export const FORBIDDEN_TERMS_EN = [
  'hp', 'health', 'hunger', 'thirst', 'stamina', 'sanity', 'mana',
  'zombie', 'infection', 'ammo', 'food', 'water', 'wand', 'spell',
] as const;
export const FORBIDDEN_TERMS_KO = ['체력', '허기', '갈증', '좀비', '마나', '감염', '정신력', '탄약'] as const;

export interface TermHit { line: number; term: string; text: string }

/** 영어는 단어 경계(대소문자 무시, snake/camel 조각 포함), 한국어는 부분 문자열로 찾는다 */
export function findForbiddenTerms(source: string): TermHit[] {
  const hits: TermHit[] = [];
  source.split('\n').forEach((text, i) => {
    // camelCase 를 조각으로 나눈다: maxHealth → max Health
    const words = text
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .split(/[^a-z0-9]+/);
    for (const term of FORBIDDEN_TERMS_EN) {
      if (words.includes(term)) hits.push({ line: i + 1, term, text: text.trim() });
    }
    for (const term of FORBIDDEN_TERMS_KO) {
      if (text.includes(term)) hits.push({ line: i + 1, term, text: text.trim() });
    }
  });
  return hits;
}

function listTsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listTsFiles(path);
    return /\.(ts|tsx|mts|cts)$/.test(name) ? [path] : [];
  });
}

const srcDir = fileURLToPath(new URL('../src', import.meta.url));

describe('findForbiddenTerms (검사기 자체)', () => {
  it.each([
    ['const hp = 3;', 'hp'],
    ["meter === 'hunger'", 'hunger'],
    ['const maxHealth = 10;', 'health'],
    ['const max_stamina = 5;', 'stamina'],
    ['// 좀비가 나타나면', '좀비'],
    ['const label = "체력";', '체력'],
  ])('%s 에서 %s 를 찾는다', (source, term) => {
    expect(findForbiddenTerms(source).map((h) => h.term)).toContain(term);
  });

  it.each(['const hpx = 1;', 'shipment', 'const mapHandler = 1;', 'meterKey', 'stat_a'])(
    '%s 는 오탐하지 않는다',
    (source) => {
      expect(findForbiddenTerms(source)).toEqual([]);
    },
  );
});

describe('packages/engine/src 에 세계관 용어가 없다', () => {
  const files = listTsFiles(srcDir);

  it('검사 대상 파일이 있다', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files.map((f) => [relative(srcDir, f), f]))('%s', (_name, file) => {
    const hits = findForbiddenTerms(readFileSync(file, 'utf8'));
    expect(hits.map((h) => `${h.line}: [${h.term}] ${h.text}`)).toEqual([]);
  });
});
