import type { GameCondition, GameOwnershipStatus, MyGameResult } from '../types';
import { translate } from './translate';

const OWNERSHIP: Record<GameOwnershipStatus, string> = {
  보유중: 'ownership.owned',
  '하고 싶음': 'ownership.wishlist',
  빌려줌: 'ownership.lent',
  빌림: 'ownership.borrowed',
  판매예정: 'ownership.forSale',
  판매완료: 'ownership.sold',
  분실: 'ownership.lost',
  처분: 'ownership.removed'
};

const CONDITION: Record<GameCondition, string> = {
  미개봉: 'condition.sealed',
  최상: 'condition.mint',
  상: 'condition.good',
  중: 'condition.fair',
  하: 'condition.poor'
};

const RESULT: Record<MyGameResult, string> = {
  승리: 'result.win',
  패배: 'result.loss',
  무승부: 'result.draw',
  참여: 'result.joined'
};

/** Preset genre tags stay stored in Korean. Unknown tags are shown as entered. */
const GENRE: Record<string, string> = {
  전략: 'game.genres.strategy',
  엔진빌딩: 'game.genres.engine',
  일꾼배치: 'game.genres.worker',
  타일배치: 'game.genres.tile',
  덱빌딩: 'game.genres.deck',
  추상전략: 'game.genres.abstract',
  파티: 'game.genres.party',
  블러핑: 'game.genres.bluff',
  추리: 'game.genres.deduction',
  마피아: 'game.genres.social',
  주사위: 'game.genres.dice',
  협력: 'game.genres.coop',
  가족: 'game.genres.family',
  '2인전용': 'game.genres.twoPlayer',
  경제: 'game.genres.economic',
  셋컬렉션: 'game.genres.setCollection',
  순발력: 'game.genres.speed',
  기타: 'game.genres.other',
  미분류: 'game.genres.unsorted'
};

export function ownershipLabel(status: GameOwnershipStatus): string {
  return translate(OWNERSHIP[status]);
}

export function conditionLabel(status: GameCondition): string {
  return translate(CONDITION[status]);
}

export function resultLabel(status: MyGameResult): string {
  return translate(RESULT[status]);
}

export function resultLabelOrRaw(status: string): string {
  return status in RESULT ? translate(RESULT[status as MyGameResult]) : status;
}

export function genreLabel(tag: string): string {
  const key = GENRE[tag];
  return key ? translate(key) : tag;
}
