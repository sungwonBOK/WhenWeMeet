# 언제 만날래?

모임장이 날짜와 시간 범위를 정해 링크를 단톡방에 올리면, 참여자가 로그인 없이 되는 시간을 표에 칠하고, 앱이 가장 많이 모일 수 있는 시간을 찾아 주는 모바일 웹앱입니다.

- 모임장: 카카오 로그인 → 약속 만들기 → 링크 공유 → 추천 시간·미응답자 확인 → 독촉 문구 복사 → 확정 → 공지문 복사
- 참여자: 링크 열기 → 이름 고르기 → 가능/애매 칠하기 → 제출 (같은 기기에서 수정 가능)

자세한 기준은 [docs/prd.md](docs/prd.md), 작업 내역은 [구현 계획](docs/superpowers/plans/2026-12-17-availability-grid.md)에 있습니다.

## 실행

```bash
npm install
npm run dev:local   # 실제 DB·카카오 없이 체험 (http://localhost:3100, 끄면 데이터가 사라짐)
npm run dev         # .env.local의 Supabase에 연결 (http://localhost:3000)
```

`npm run dev`를 쓰려면 `supabase/migrations`의 SQL이 해당 Supabase 프로젝트에 모두 적용되어 있어야 합니다. 환경 변수는 `.env.example`, 카카오 로그인 설정은 [docs/kakao-auth-setup.md](docs/kakao-auth-setup.md)를 참고하세요.

## 검사

```bash
npm test            # 단위 테스트 + 로컬 Postgres로 마이그레이션·동시 저장 검증
npm run typecheck
npm run build
```
