# 배포 안내 (비용 0원)

Neon(데이터), 카카오(모임장 로그인), Vercel(앱) 순서로 준비합니다. 각 사이트의 메뉴 이름은 바뀔 수 있습니다.

비밀번호나 키는 채팅, 문서, GitHub에 올리지 말고 `.env.local`과 Vercel 환경 변수에만 넣으세요. `.env.local`은 GitHub에 올라가지 않도록 설정되어 있습니다.

## 1. Neon 데이터베이스

1. [neon.com](https://neon.com)에 가입하고 새 프로젝트를 만듭니다. 지역은 한국에서 가까운 곳(예: Singapore)을 고릅니다.
2. **Connect**를 눌러 **Connection pooling**을 켠 접속 주소를 복사합니다. `postgresql://`로 시작합니다.
3. `.env.local`의 `DATABASE_URL`에 붙여 넣습니다.
4. 표를 만듭니다. 여러 번 실행해도 안전합니다.

   ```bash
   npm run db:migrate
   ```

## 2. 카카오 로그인

1. [카카오 개발자 콘솔](https://developers.kakao.com)에서 앱을 만들고 **카카오 로그인**을 켭니다.
2. **Redirect URI**에 등록합니다.
   - `http://localhost:3000/api/auth/kakao/callback`
   - 배포한 뒤: `https://<배포 주소>/api/auth/kakao/callback`
3. **REST API 키**를 `.env.local`의 `KAKAO_REST_API_KEY`에 넣습니다.
4. **Client Secret**이 켜져 있으면 그 값을 `KAKAO_CLIENT_SECRET`에 넣습니다.

앱은 카카오 회원번호만 사용합니다. 이름, 이메일 같은 동의 항목은 필요 없습니다.

## 3. 내 컴퓨터에서 확인

`npm run dev`를 실행하고 http://localhost:3000 에서 로그인, 약속 만들기, 응답을 해 봅니다.

## 4. Vercel 배포

1. GitHub에 코드를 올린 뒤 [vercel.com](https://vercel.com)에서 저장소를 가져옵니다.
2. 환경 변수에 `.env.local`과 같은 값을 넣습니다: `DATABASE_URL`, `SESSION_SECRET`, `KAKAO_REST_API_KEY`, `KAKAO_CLIENT_SECRET`(쓰는 경우).
3. 배포가 끝나면 주소를 카카오 Redirect URI에 추가합니다.
4. `vercel.json`은 서버를 싱가포르(`sin1`)에 둡니다. Neon을 다른 지역에 만들었다면 가까운 지역으로 바꿉니다.

Vercel 무료 요금제는 비상업적 개인 용도로만 쓸 수 있습니다.

## 5. 통계 보기

- **방문자 수, 유입 경로, 기기**: Vercel 프로젝트의 **Analytics** 탭에서 **Enable**을 누르고 다시 배포합니다. 이후의 방문부터 같은 탭에 쌓입니다. 약속의 고유 주소는 `/polls/[pollId]`로 가려서 보냅니다.
- **약속 수, 응답 수**: Vercel 환경 변수(Production)에 `STATS_PASSWORD`를 12자 이상으로 넣고 다시 배포한 뒤 `https://<배포 주소>/stats`를 엽니다. 한 번 로그인하면 그 기기에서 30일 동안 유지되고, 비밀번호를 바꾸면 모두 풀립니다.

## 6. 휴대폰 확인

실험을 시작하기 전에 안드로이드와 아이폰의 **카카오톡 안에서** 링크를 열어 확인합니다. 확인 항목은 [구현 계획](superpowers/plans/2026-12-17-availability-grid.md)의 Task 25에 있습니다.
