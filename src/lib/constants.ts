/** "애매" 한 명을 예상 참석 몇 명으로 칠지. 실험 후 조정한다. */
export const MAYBE_WEIGHT = 0.5;

/** 1단계 입력 제한. 데이터 구조와 추천 로직은 31개까지 감당한다. */
export const MAX_POLL_DATES = 7;

/** 후보 날짜는 오늘부터 이 개월 수 이내. */
export const MAX_MONTHS_AHEAD = 3;

/** 참여자 이름의 최대 글자 수. */
export const MAX_NAME_LENGTH = 20;

/** "날짜만 조율" 약속이 내부적으로 쓰는 단 하나의 시간 칸. */
export const ALL_DAY_HOUR = 0;
