# 말씀결

2027년 성경일독과 말씀 게임. https://hanyj123-cmd.github.io/SermonNotes/

- `docs/` 사이트 (GitHub Pages, 빌드 없음)
  - `core.js` 공통 부품 · `app.js` 화면 길잡이 · `year.js` 성경일독 · `life.js` 생명의 삶 묵상 · `reader.js` 본문과 주석 · `marks.js` 형광펜 · `notes.js` 노트 · `game*.js` 말씀 게임 · `float.js` 떠 있는 재생창 · `admin.js` 관리 · `sw.js` 알림
  - `data/year/` 본문표 `schedule.json`, 책 소개 `books.json`, 장별 음원 `videos.json`, 설정과 설교 `index.json`, 날마다의 설명 · 퀴즈 · 질문 `g/`
  - `data/year/deep/` 「자세히 보기」 글 (매일 새벽 클로드 예약 작업이 씁니다. 쓰는 법 `scripts/DEEP.md`, 확인 `scripts/check-deep.mjs`), `data/year/lectures.json` 장마다의 설교와 강의, `data/map.json` 지도 땅 모양 (Natural Earth, 누구나 쓸 수 있음). 시대와 땅 이름은 `world.js`
  - `data/life/` 묵상 본문표와 날마다의 묵상, `data/comm/` 장별 주석 (매튜 헨리 · 절별. 허락을 받고 로그인한 사람에게만 보여 주는 글이라 잠근 파일만 둡니다. 만들기: `scripts/comm-pack.mjs`, 여는 열쇠는 저장 서버의 스크립트 속성 `COMM_KEY`)
- `apps-script/Code.gs` 저장 서버 (구글 시트의 Apps Script 에 붙여 넣고 새 버전으로 배포)
- `scripts/sync.mjs` 날마다 자료 준비 (GitHub Actions `sync.yml`): Gemini 로 만들기 → 정답을 감추고 다시 풀어 확인 → 시트에 저장 → `docs/data/year` 로 내보내기
- 성경 본문은 저장하지 않고 교회 성경 서버에서 바로 가져옵니다.

`npm test` 로 서버 코드와 자료 만들기를 확인합니다. 게임 규칙(`docs/game-data.js`)을 바꾸면 `node scripts/game-conf.mjs` 를 실행하세요.
이전 사이트는 `backup/2026-12-29-before-bible-year` 브랜치에 있습니다.
