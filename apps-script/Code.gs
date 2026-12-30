// 말씀결 — Apps Script 웹앱 (저장 서버)
//  1) 구글 로그인 · 개인 노트 · 도장과 게임 기록   2) 성경일독 알림   3) 관리 화면 (관리 비밀번호)
//
// 이 코드는 Google Sheet의 [확장 프로그램 → Apps Script]에 통째로 붙여 넣고 [배포 → 배포 관리 → 새 버전]으로 올립니다.
// 아래 값들은 코드에 쓰지 않고 [프로젝트 설정 → 스크립트 속성]에 저장합니다.
//   ADMIN_PASSWORD    관리 비밀번호
//   GOOGLE_CLIENT_ID  구글 로그인용 OAuth 클라이언트 ID  (…apps.googleusercontent.com)
//   ALLOWED_EMAILS    쓸 수 있는 구글 계정 (쉼표로 구분). 비워 두면 구글 계정이 있는 누구나 가능
//   SESSION_SECRET    (자동 생성) 30일 로그인 유지용 서명 비밀키
//   PUSH_PRIVATE      (자동 생성) 알림을 보낼 때 쓰는 서명 비밀키. 지우면 모두 알림을 다시 켜야 합니다.
//   COMM_KEY          (자동 저장) 잠긴 주석 파일을 여는 열쇠. 로그인한 사람에게만 건넵니다.
//   GITHUB_TOKEN      관리 화면의 "다시 만들기"와 날마다 자동 만들기에 쓰는 GitHub 토큰 (이 저장소의 Actions 읽기/쓰기만)
//   GITHUB_REPO       예: hanyj123-cmd/SermonNotes
//   GITHUB_REF        (선택) 실행할 브랜치. 비워 두면 main

const SERVER_VERSION = '2027.5';

// 주석을 여는 열쇠. 저장소에는 늘 비워 둡니다 (누구나 볼 수 있는 곳이라서). 한 번이라도 채워서 배포하면
// 스크립트 속성 COMM_KEY 로 옮겨 두고, 그 뒤에는 비어 있는 새 코드를 붙여 넣어도 그대로 이어집니다.
const COMM_KEY_ONCE = '';

const NOTES_SHEET = 'Notes';
const NOTE_HEADERS = ['user_sub', 'email', 'video_id', 'memo', 'answers_json', 'checks_json', 'updated_at', 'fields_json', 'marks_json'];
const MAX_MARKS = 500; // 하루 본문에 남길 수 있는 형광펜 · 밑줄 · 메모 조각 수
const MARK_COLORS = ['yellow', 'green', 'pink', 'sky', 'orange', 'purple', 'red', 'blue'];
const MAX_FIELDS = 80; // 모드별 개인 기록(묵상 답, 삶의 적용, 소그룹 메모 등) 칸 수
const MAX_FIELD_LEN = 5000;
const MAX_MEMO = 20000;
const MAX_ANSWER = 5000;
const MAX_ITEMS = 20;
const MAX_CELL = 49000; // 구글 시트 셀 하나의 한도는 50,000자

/* ---------- 웹 요청 진입점 ---------- */

function doGet() {
  return json({ ok: true, app: '말씀결', version: SERVER_VERSION });
}

// POST (text/plain, JSON 본문)
//   notes_* · game_* : 로그인 토큰으로 본인 확인 후 본인 기록만 읽고 씁니다.
//   그 외            : 관리 비밀번호 확인 후 관리 작업을 합니다.
function doPost(e) {
  let body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json({ ok: false, error: '요청 형식이 올바르지 않습니다.' });
  }
  const action = String(body.action || '');

  if (action.indexOf('notes_') === 0) return json(handleNotes(action, body));
  if (action.indexOf('game_') === 0) return json(handleGame(action, body));

  if (!passwordOk(body.password)) {
    return json({ ok: false, error: '비밀번호가 맞지 않습니다.' });
  }
  if (action === 'check') return json({ ok: true, version: SERVER_VERSION });
  if (action === 'sync_status') return json(guarded(syncStatus));
  if (action === 'sync_run') return json(guarded(function () { return syncRun(body); }));
  if (action === 'year_get') return json(guarded(yearGet));

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (action === 'year_set') return json(yearSet(body));
    if (action === 'year_guide_save') return json(yearGuideSave(body));
    if (action === 'daily_dawn_set') return json(dailyDawnSet(body));
    return json({ ok: false, error: '알 수 없는 작업입니다.' });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- 공통 ---------- */

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function prop(name) {
  return PropertiesService.getScriptProperties().getProperty(name) || '';
}

function passwordOk(input) {
  const real = prop('ADMIN_PASSWORD');
  if (!real) return false;
  return String(input || '') === real;
}

/* ---------- 구글 로그인 확인 ---------- */

function sha256(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

// 브라우저가 보낸 구글 ID 토큰이 진짜인지, 우리 앱용인지, 허용된 계정인지 확인합니다.
// 실패하면 Error('auth') 또는 Error('forbidden') 를 던집니다.
function verifyIdToken(token) {
  if (!token) throw new Error('auth');
  const cache = CacheService.getScriptCache();
  const key = 'tok_' + sha256(String(token));
  const hit = cache.get(key);
  if (hit) {
    const cached = JSON.parse(hit);
    if (cached.exp * 1000 > Date.now()) return cached;
  }

  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), {
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) throw new Error('auth');
  const t = JSON.parse(res.getContentText());

  const clientId = prop('GOOGLE_CLIENT_ID');
  if (!clientId || t.aud !== clientId) throw new Error('auth');
  if (t.iss !== 'accounts.google.com' && t.iss !== 'https://accounts.google.com') throw new Error('auth');
  if (String(t.email_verified) !== 'true') throw new Error('auth');
  const exp = Number(t.exp);
  if (!(exp * 1000 > Date.now()) || !t.sub) throw new Error('auth');

  checkAllowed(t.email);

  const user = { sub: String(t.sub), email: String(t.email || ''), name: String(t.name || ''), exp: exp };
  const ttl = Math.min(600, Math.max(1, Math.floor(exp - Date.now() / 1000)));
  cache.put(key, JSON.stringify(user), ttl);
  return user;
}

// ALLOWED_EMAILS 가 설정되어 있으면, 그 목록에 있는 계정만 통과시킵니다. (로그인할 때마다 다시 확인)
function checkAllowed(email) {
  const allowed = prop('ALLOWED_EMAILS')
    .split(',')
    .map(function (x) { return x.trim().toLowerCase(); })
    .filter(Boolean);
  if (allowed.length && allowed.indexOf(String(email || '').toLowerCase()) < 0) throw new Error('forbidden');
}

/* ---------- 로그인 유지 (앱 전용 세션 토큰) ----------
   구글 ID 토큰은 1시간이면 만료됩니다. 그래서 로그인할 때 한 번만 구글 토큰을 확인하고,
   서버가 서명한 30일짜리 세션 토큰을 내려줍니다. 서명 비밀키(SESSION_SECRET)는 처음 쓸 때 자동으로 만들어
   스크립트 속성에 저장됩니다. 비밀키를 지우면 모든 로그인이 한꺼번에 풀립니다. */

const SESSION_DAYS = 30;

function sessionSecret() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty('SESSION_SECRET');
  if (s) return s;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    s = props.getProperty('SESSION_SECRET');
    if (!s) {
      s = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid();
      props.setProperty('SESSION_SECRET', s);
    }
    return s;
  } finally {
    lock.releaseLock();
  }
}

function sign(text) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(text, sessionSecret()));
}

function sameText(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function issueSession(user) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  const payload = Utilities.base64EncodeWebSafe(
    JSON.stringify({ sub: user.sub, email: user.email, name: user.name || '', exp: exp }),
    Utilities.Charset.UTF_8
  );
  return { token: payload + '.' + sign(payload), exp: exp };
}

function verifySession(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2 || !sameText(sign(parts[0]), parts[1])) throw new Error('auth');
  let p;
  try {
    p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString('UTF-8'));
  } catch (err) {
    throw new Error('auth');
  }
  if (!p || !p.sub || !(Number(p.exp) * 1000 > Date.now())) throw new Error('auth');
  checkAllowed(p.email); // 허용 목록에서 빠진 계정은 세션이 남아 있어도 바로 막힙니다.
  return { sub: String(p.sub), email: String(p.email || ''), name: String(p.name || ''), exp: Number(p.exp) };
}

function authError(err) {
  const m = String(err && err.message ? err.message : err);
  if (m === 'forbidden') {
    return { ok: false, code: 'forbidden', error: '이 구글 계정은 노트를 사용할 수 없습니다. (허용된 계정이 아닙니다)' };
  }
  return { ok: false, code: 'auth', error: '로그인이 필요합니다. 다시 로그인해 주세요.' };
}

/* ---------- 개인 노트 ---------- */

function handleNotes(action, body) {
  // 로그인 직후 한 번: 구글 ID 토큰을 확인하고 30일짜리 앱 전용 세션 토큰을 발급합니다.
  if (action === 'notes_login') {
    try {
      const u = verifyIdToken(body.id_token);
      const s = issueSession(u);
      return { ok: true, session: s.token, expires_at: s.exp, user: { name: u.name, email: u.email } };
    } catch (err) {
      return authError(err);
    }
  }

  // 그 외 노트 요청: 앱 세션 토큰으로 확인합니다. (구글 ID 토큰을 직접 보내는 방식도 그대로 허용)
  let user;
  try {
    user = body.session ? verifySession(body.session) : verifyIdToken(body.id_token);
  } catch (err) {
    return authError(err);
  }
  try {
    if (action === 'notes_get') return notesGet(user, body);
    if (action === 'notes_comm_key') return commKey();
    if (action.indexOf('notes_alarm_') === 0) {
      const lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try {
        return handleAlarm(user, action, body);
      } finally {
        lock.releaseLock();
      }
    }
    if (action === 'notes_list') return notesList(user);
    if (action === 'notes_marks_save') {
      const lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try {
        return marksSave(user, body);
      } finally {
        lock.releaseLock();
      }
    }
    if (action === 'notes_save') {
      const lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try {
        return notesSave(user, body);
      } finally {
        lock.releaseLock();
      }
    }
    return { ok: false, error: '알 수 없는 작업입니다.' };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

// 주석(매튜 헨리 · 절별)은 허락을 받고 로그인한 사람에게만 보여 줍니다. 파일은 잠겨 있고 열쇠는 여기에만 있습니다.
function commKey() {
  if (COMM_KEY_ONCE && prop('COMM_KEY') !== COMM_KEY_ONCE) PropertiesService.getScriptProperties().setProperty('COMM_KEY', COMM_KEY_ONCE);
  const key = prop('COMM_KEY');
  return key ? { ok: true, key: key } : { ok: false, code: 'nokey', error: '주석 열쇠가 아직 없습니다.' };
}

function getNotesSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(NOTES_SHEET);
  if (!sh) {
    sh = ss.insertSheet(NOTES_SHEET);
    sh.getRange(1, 1, 1, NOTE_HEADERS.length).setValues([NOTE_HEADERS]);
    // 모든 칸을 '텍스트'로 고정: 긴 숫자 ID가 깨지거나, "=" 로 시작하는 메모가 수식으로 실행되는 것을 막습니다.
    sh.getRange(1, 1, sh.getMaxRows(), NOTE_HEADERS.length).setNumberFormat('@');
  } else if (sh.getLastColumn() < NOTE_HEADERS.length) {
    // 예전 버전에서 만든 Notes 탭에 새 열(fields_json, marks_json)을 덧붙입니다
    const have = Math.max(1, sh.getLastColumn());
    sh.getRange(1, 1, 1, NOTE_HEADERS.length).setValues([NOTE_HEADERS]);
    sh.getRange(1, have + 1, sh.getMaxRows(), NOTE_HEADERS.length - have).setNumberFormat('@');
  }
  return sh;
}

function checkVideoId(v) {
  const id = String(v || '');
  if (!/^[\w-]{6,20}$/.test(id)) throw new Error('영상 정보가 올바르지 않습니다.');
  return id;
}

function findNoteRow(sh, sub, videoId) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const vals = sh.getRange(2, 1, last - 1, 3).getValues();
  for (let i = 0; i < vals.length; i++) {
    if (String(vals[i][0]) === sub && String(vals[i][2]) === videoId) return i + 2;
  }
  return 0;
}

function parseJsonArray(text) {
  try {
    const v = JSON.parse(String(text || '[]'));
    return Array.isArray(v) ? v : [];
  } catch (err) {
    return [];
  }
}

function parseJsonObject(text) {
  try {
    const v = JSON.parse(String(text || '{}'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch (err) {
    return {};
  }
}

function notesGet(user, body) {
  const videoId = checkVideoId(body.video_id);
  const sh = getNotesSheet();
  const row = findNoteRow(sh, user.sub, videoId);
  if (!row) return { ok: true, note: null };
  const r = sh.getRange(row, 1, 1, NOTE_HEADERS.length).getValues()[0];
  return {
    ok: true,
    note: {
      memo: String(r[3] || ''),
      answers: parseJsonArray(r[4]),
      checks: parseJsonArray(r[5]),
      updated_at: String(r[6] || ''),
      fields: parseJsonObject(r[7]),
      marks: parseJsonArray(r[8]),
    },
  };
}

// 모드별 개인 기록(fields): { "qt.q.0": "…", "group.note.3": "…" } — 키는 영문·숫자·점·밑줄·하이픈만
function cleanFields(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let n = 0;
  Object.keys(raw).forEach(function (k) {
    if (n >= MAX_FIELDS || !/^[\w.-]{1,40}$/.test(k)) return;
    const v = String(raw[k] === undefined || raw[k] === null ? '' : raw[k]).slice(0, MAX_FIELD_LEN);
    if (v.trim() === '') return; // 비운 칸은 저장하지 않음
    out[k] = v;
    n++;
  });
  return out;
}

// 보낸 항목만 바꿉니다 (memo / answers / checks / fields 중 body 에 있는 것만 덮어씀)
function notesSave(user, body) {
  const videoId = checkVideoId(body.video_id);
  const sh = getNotesSheet();
  const found = findNoteRow(sh, user.sub, videoId);
  const prev = found ? sh.getRange(found, 1, 1, NOTE_HEADERS.length).getValues()[0] : [];

  let memo = String(prev[3] || '');
  if (body.memo !== undefined) memo = String(body.memo || '').slice(0, MAX_MEMO);

  let answersJson = String(prev[4] || '[]');
  if (body.answers !== undefined) {
    const answers = (Array.isArray(body.answers) ? body.answers : []).slice(0, MAX_ITEMS).map(function (x) {
      return { q: String((x && x.q) || '').slice(0, 500), a: String((x && x.a) || '').slice(0, MAX_ANSWER) };
    });
    answersJson = JSON.stringify(answers);
  }

  let checksJson = String(prev[5] || '[]');
  if (body.checks !== undefined) {
    const checks = (Array.isArray(body.checks) ? body.checks : []).slice(0, MAX_ITEMS).map(function (x) {
      const date = String((x && x.date) || '');
      return {
        t: String((x && x.t) || '').slice(0, 300),
        done: !!(x && x.done),
        date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
      };
    });
    checksJson = JSON.stringify(checks);
  }

  let fieldsJson = String(prev[7] || '{}');
  if (body.fields !== undefined) fieldsJson = JSON.stringify(cleanFields(body.fields));

  if (answersJson.length > MAX_CELL || checksJson.length > MAX_CELL || fieldsJson.length > MAX_CELL) {
    throw new Error('기록이 너무 깁니다. 조금 줄여 주세요.');
  }

  const row = found || sh.getLastRow() + 1;
  const range = sh.getRange(row, 1, 1, NOTE_HEADERS.length);
  range.setNumberFormat('@');
  range.setValues([[user.sub, user.email, videoId, memo, answersJson, checksJson, new Date().toISOString(), fieldsJson, String(prev[8] || '[]')]]);
  return { ok: true };
}


// 형광펜·밑줄·메모 (marks_json). 본인 것만, 하루 본문 단위로 통째로 저장합니다.
function cleanMarks(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const out = [];
  const idRe = /^[\w-]{1,48}$/;
  for (let i = 0; i < list.length && out.length < MAX_MARKS; i++) {
    const m = list[i] || {};
    const s = Number(m.s);
    const e = Number(m.e);
    if (!idRe.test(String(m.id || '')) || !idRe.test(String(m.g || '')) || !/^[a-z0-9]{1,20}$/.test(String(m.k || ''))) continue;
    if (!(s >= 0 && e > s && e <= 100000 && Math.floor(s) === s && Math.floor(e) === e)) continue;
    if (m.st !== 'hl' && m.st !== 'ul') continue;
    if (MARK_COLORS.indexOf(String(m.c)) < 0) continue;
    out.push({
      id: String(m.id), g: String(m.g), k: String(m.k), s: s, e: e,
      q: String(m.q || '').slice(0, 400), st: m.st, c: String(m.c),
      n: String(m.n || '').slice(0, 2000), at: String(m.at || '').slice(0, 30),
    });
  }
  return out;
}

function marksSave(user, body) {
  const videoId = checkVideoId(body.video_id);
  const json = JSON.stringify(cleanMarks(body.marks));
  if (json.length > MAX_CELL) throw new Error('이 본문에 남긴 표시·메모가 너무 많습니다. 몇 개를 지워 주세요.');
  const sh = getNotesSheet();
  const found = findNoteRow(sh, user.sub, videoId);
  const stamp = new Date().toISOString();
  if (found) {
    sh.getRange(found, 7).setNumberFormat('@').setValues([[stamp]]);
    sh.getRange(found, 9).setNumberFormat('@').setValues([[json]]);
  } else {
    const range = sh.getRange(sh.getLastRow() + 1, 1, 1, NOTE_HEADERS.length);
    range.setNumberFormat('@');
    range.setValues([[user.sub, user.email, videoId, '', '[]', '[]', stamp, '{}', json]]);
  }
  return { ok: true };
}

// 내가 무엇이든 남긴 날 목록 (묵상 달력용)
function notesList(user) {
  const sh = getNotesSheet();
  const last = sh.getLastRow();
  if (last < 2) return { ok: true, items: [] };
  const vals = sh.getRange(2, 1, last - 1, NOTE_HEADERS.length).getValues();
  const items = [];
  vals.forEach(function (r) {
    if (String(r[0]) !== user.sub) return;
    const hasMemo = String(r[3] || '').trim() !== '';
    const hasAnswer = parseJsonArray(r[4]).some(function (x) { return x && String(x.a || '').trim() !== ''; });
    const hasCheck = parseJsonArray(r[5]).some(function (x) { return x && x.done; });
    const hasField = Object.keys(parseJsonObject(r[7])).length > 0;
    const hasMark = parseJsonArray(r[8]).length > 0;
    if (hasMemo || hasAnswer || hasCheck || hasField || hasMark) items.push({ video_id: String(r[2]), updated_at: String(r[6] || '') });
  });
  return { ok: true, items: items };
}

/* ---------- 지금 동기화 (GitHub Actions 실행) ---------- */

const GH_WORKFLOW = 'sync.yml';

function guarded(fn) {
  try {
    return fn();
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

// GitHub API 호출. 토큰은 스크립트 속성에만 있고 화면으로는 절대 나가지 않습니다.
function ghRequest(method, path, payload) {
  const token = prop('GITHUB_TOKEN');
  const repo = prop('GITHUB_REPO');
  if (!token || !repo) {
    throw new Error('GitHub 연결이 아직 설정되지 않았습니다. (스크립트 속성 GITHUB_TOKEN, GITHUB_REPO 를 추가하세요)');
  }
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    throw new Error('GITHUB_REPO 형식이 올바르지 않습니다. 예: hanyj123-cmd/SermonNotes');
  }
  const opts = {
    method: method,
    muteHttpExceptions: true,
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  };
  if (payload) {
    opts.contentType = 'application/json';
    opts.payload = JSON.stringify(payload);
  }
  const res = UrlFetchApp.fetch('https://api.github.com/repos/' + repo + path, opts);
  const code = res.getResponseCode();
  let body = {};
  try {
    body = JSON.parse(res.getContentText() || '{}');
  } catch (err) {
    body = {};
  }
  if (code === 401) throw new Error('GitHub 토큰이 올바르지 않거나 만료되었습니다. 새 토큰을 만들어 GITHUB_TOKEN 을 바꿔 주세요.');
  if (code === 403 || code === 404) {
    throw new Error('GitHub에서 접근을 거부했습니다. 저장소 이름(GITHUB_REPO)과, 토큰의 Actions "Read and write" 권한을 확인하세요.');
  }
  if (code === 422) {
    throw new Error('GitHub가 실행 요청을 받아들이지 않았습니다: ' + String(body.message || '').slice(0, 150) + ' (브랜치 이름 GITHUB_REF 와 sync.yml 을 확인하세요)');
  }
  if (code >= 300) throw new Error('GitHub 응답 오류 (' + code + ')');
  return { code: code, body: body };
}

// 가장 최근 실행 한 건의 상태
function latestRun() {
  const r = ghRequest('get', '/actions/workflows/' + GH_WORKFLOW + '/runs?per_page=1');
  const run = (r.body.workflow_runs || [])[0];
  if (!run) return { state: 'none' };
  let state = 'running';
  if (run.status === 'completed') state = run.conclusion === 'success' ? 'success' : 'failed';
  return {
    state: state,
    started_at: run.run_started_at || run.created_at || '',
    updated_at: run.updated_at || '',
    event: run.event || '',
    url: run.html_url || '',
  };
}

function syncStatus() {
  return { ok: true, run: latestRun() };
}


// GitHub Actions(sync.yml)에 실행을 요청합니다. categories: daily(일독 · 묵상 · 주석 만들기) · life(생명의 삶 묵상만) · dawn_video(새벽설교) · none(시트 내용을 사이트에 반영만)
function dispatchSync(categories, extra) {
  const inputs = Object.assign({ categories: categories }, extra || {});
  ghRequest('post', '/actions/workflows/' + GH_WORKFLOW + '/dispatches', { ref: prop('GITHUB_REF') || 'main', inputs: inputs });
}
function tryDispatch(categories, extra) {
  try {
    dispatchSync(categories, extra);
    return true;
  } catch (err) {
    return false;
  }
}

// body: { dates: ['2027-01-06', …], force } — 비우면 오늘부터 한 주 가운데 빠진 날만
function syncRun(body) {
  if (latestRun().state === 'running') return { ok: false, error: '이미 만드는 중입니다. 끝난 뒤에 다시 눌러 주세요.' };
  if (body.dawn === true) {
    dispatchSync('dawn_video', { daily_force: 'true' });
    return { ok: true };
  }
  const dates = (Array.isArray(body.dates) ? body.dates : [])
    .map(function (d) { return String(d || '').trim(); })
    .filter(function (d, i, a) { return /^\d{4}-\d{2}-\d{2}$/.test(d) && a.indexOf(d) === i; })
    .slice(0, 14);
  const extra = {};
  if (dates.length) extra.daily_dates = dates.join(',');
  if (dates.length && (body.force === true || body.daily_force === true)) extra.daily_force = 'true';
  dispatchSync(body.life === true ? 'life' : 'daily', extra);
  return { ok: true, dates: dates };
}

/* ---------- 설정 — Settings 탭 ---------- */

const SETTINGS_SHEET = 'Settings';
const SETTINGS_HEADERS = ['key', 'value'];
function getSettingsSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SETTINGS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(SETTINGS_SHEET);
    sh.getRange(1, 1, 1, 2).setValues([SETTINGS_HEADERS]);
  }
  return sh;
}

function readSettingsMap() {
  const sh = getSettingsSheet();
  const last = sh.getLastRow();
  const out = {};
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, 2).getValues().forEach(function (r) {
    const k = String(r[0] || '').trim();
    if (k) out[k] = String(r[1] === undefined || r[1] === null ? '' : r[1]);
  });
  return out;
}

function writeSetting(key, value) {
  const sh = getSettingsSheet();
  const last = sh.getLastRow();
  const keys = last >= 2 ? sh.getRange(2, 1, last - 1, 1).getValues() : [];
  for (let i = 0; i < keys.length; i++) {
    if (String(keys[i][0]).trim() === key) {
      sh.getRange(i + 2, 2).setNumberFormat('@').setValues([[value]]);
      return;
    }
  }
  const row = Math.max(2, last + 1);
  sh.getRange(row, 1, 1, 2).setNumberFormat('@').setValues([[key, value]]);
}

const DAWN_DEFAULT_PLAYLIST = 'https://youtube.com/playlist?list=PLexqr1dnrjPzF_IXx_pR1YRKUx13rX7CT&si=sZADQZD6sK25peYz';
function playlistIdOf(s) {
  const t = String(s || '').trim();
  if (/^(PL|UU|OL|FL)[\w-]{10,}$/.test(t)) return t;
  const m = /[?&]list=([\w-]{10,})/.exec(t);
  return m ? m[1] : '';
}


/* ---------- 작은 도구 ---------- */

function cleanEditText(raw, max) {
  return String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

// 유튜브 주소(watch?v= · youtu.be · shorts · live · embed) 또는 11자리 영상 ID → 영상 ID, 아니면 ''
function parseVideoId(input) {
  const s = String(input || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})(?![\w-])/.exec(s);
  return m ? m[1] : '';
}

function todayString() {
  return Utilities.formatDate(new Date(), 'America/Toronto', 'yyyy-MM-dd');
}

function youtubeTitle(videoId) {
  try {
    const res = UrlFetchApp.fetch(
      'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + videoId),
      { muteHttpExceptions: true }
    );
    if (res.getResponseCode() !== 200) return '';
    return String(JSON.parse(res.getContentText()).title || '');
  } catch (err) {
    return '';
  }
}

/* ---------- 말씀결 게임 (Game 탭) ----------
   구글 로그인한 사람마다 한 줄: 경험치 · 달란트 · 연속 도장 · 여정 · 옷장(아이템) 을 state_json 에 담습니다.
   퀴즈 채점은 서버가 Daily 탭의 그날 퀴즈로 다시 합니다(화면이 보낸 점수를 그대로 믿지 않습니다).
   날짜는 토론토 기준입니다. 규칙·아이템 값은 아래 GAME_CONF(docs/game-data.js 에서 자동 생성)를 씁니다. */

// <GAME_CONF> (scripts/game-conf.mjs 가 docs/game-data.js 에서 만듭니다 — 직접 고치지 마세요)
const GAME_CONF = {"rules":{"xp":{"mc":4,"blank":6,"perfect":20,"stamp":20,"reflect":10,"read":15},"talent":{"mc":2,"blank":3,"perfect":15,"stamp":10,"reflect":5,"read":8,"week":50,"comeback":20},"passRate":0.5,"dailyScored":2,"freezePrice":120,"freezeMax":2},"score":{"base":100,"speedMax":50,"speedFast":3000,"limitMc":20000,"limitBlank":30000,"minMs":1000,"maxMs":120000,"comboStep":10,"comboCap":5,"perfect":300},"streak":[[30,2],[14,1.7],[7,1.5],[3,1.2],[1,1]],"journeys":{"pilgrim":{"steps":11,"xpPerStep":160,"title":"천성에 이른 순례자","rewards":{"1":"staff","3":"scroll","4":"robe_linen","6":"lamp","11":"laurel"}},"armor":{"steps":18,"xpPerStep":100,"title":"믿음의 용사","rewards":{"18":"bg_stars"}},"tree":{"steps":13,"xpPerStep":140,"title":"열매 맺는 나무","rewards":{"4":"bg_garden","13":"halo_flower"}}},"armor":["belt_bronze","chest_bronze","feet_bronze","shield_bronze","helmet_bronze","sword_bronze","belt_silver","chest_silver","feet_silver","shield_silver","helmet_silver","sword_silver","belt_gold","chest_gold","feet_gold","shield_gold","helmet_gold","sword_gold"],"items":{"s1":["skin",0,"start"],"s2":["skin",0,"start"],"s3":["skin",0,"start"],"hair_short":["hair",0,"start"],"hair_bob":["hair",0,"start"],"hair_long":["hair",0,"start"],"hair_bun":["hair",0,"start"],"hair_curly":["hair",60,"shop"],"hair_spiky":["hair",60,"shop"],"black":["hairColor",0,"start"],"brown":["hairColor",0,"start"],"gray":["hairColor",40,"shop"],"auburn":["hairColor",40,"shop"],"blond":["hairColor",40,"shop"],"robe_brown":["robe",0,"start"],"robe_blue":["robe",80,"shop"],"robe_green":["robe",80,"shop"],"robe_red":["robe",120,"shop"],"robe_purple":["robe",200,"shop"],"robe_star":["robe",400,"shop"],"robe_linen":["robe",0,"journey"],"straw_hat":["head",100,"shop"],"scarf":["head",120,"shop"],"laurel":["head",0,"journey"],"halo_flower":["head",0,"journey"],"staff":["handR",0,"journey"],"scroll":["handR",0,"journey"],"lamp":["handL",0,"journey"],"pet_fish":["pet",150,"shop"],"pet_lamb":["pet",250,"shop"],"pet_dove":["pet",300,"shop"],"pet_donkey":["pet",350,"shop"],"bg_dawn":["bg",80,"shop"],"bg_galilee":["bg",120,"shop"],"bg_rainbow":["bg",200,"shop"],"bg_zion":["bg",300,"shop"],"bg_garden":["bg",0,"journey"],"bg_stars":["bg",0,"journey"],"hair_pony":["hair",80,"shop"],"hair_side":["hair",80,"shop"],"hair_twin":["hair",120,"shop"],"hair_odango":["hair",120,"shop"],"hair_braid":["hair",150,"shop"],"hair_wave":["hair",180,"shop"],"hair_princess":["hair",300,"shop","lv5"],"midnight":["hairColor",60,"shop"],"rose":["hairColor",80,"shop"],"lavender":["hairColor",80,"shop"],"platinum":["hairColor",150,"shop","lv5"],"robe_pink":["robe",150,"shop"],"robe_kitty":["robe",220,"shop"],"robe_pearl":["robe",500,"shop","lv8"],"robe_royal":["robe",650,"shop","lv10"],"robe_gold":["robe",1200,"shop","lv15"],"ribbon":["head",90,"shop"],"star_pin":["head",120,"shop"],"kitty_band":["head",160,"shop"],"tiara_pearl":["head",450,"shop","lv8"],"crown_ruby":["head",700,"shop","lv10"],"crown_diamond":["head",1500,"shop","b:perfect10"],"neck_pearl":["chest",300,"shop"],"neck_ruby":["chest",550,"shop","lv8"],"breastplate":["chest",1300,"shop","lv12"],"bouquet":["handR",140,"shop"],"harp":["handR",450,"shop","lv8"],"scepter":["handR",1100,"shop","lv12"],"alabaster":["handL",320,"shop"],"kitty_bag":["handL",260,"shop"],"shoe_ribbon":["feet",120,"shop"],"shoe_gold":["feet",400,"shop","lv8"],"pet_kitten":["pet",300,"shop"],"pet_kitten_gray":["pet",300,"shop"],"pet_peacock":["pet",650,"shop","lv10"],"pet_lion":["pet",1400,"shop","lv15"],"bg_sakura":["bg",180,"shop"],"bg_kitty":["bg",200,"shop"],"bg_palace":["bg",600,"shop","lv10"],"bg_jerusalem":["bg",1600,"shop","lv15"],"belt_bronze":["belt",0,"journey"],"belt_silver":["belt",0,"journey"],"belt_gold":["belt",0,"journey"],"chest_bronze":["chest",0,"journey"],"chest_silver":["chest",0,"journey"],"chest_gold":["chest",0,"journey"],"feet_bronze":["feet",0,"journey"],"feet_silver":["feet",0,"journey"],"feet_gold":["feet",0,"journey"],"shield_bronze":["handL",0,"journey"],"shield_silver":["handL",0,"journey"],"shield_gold":["handL",0,"journey"],"helmet_bronze":["head",0,"journey"],"helmet_silver":["head",0,"journey"],"helmet_gold":["head",0,"journey"],"sword_bronze":["handR",0,"journey"],"sword_silver":["handR",0,"journey"],"sword_gold":["handR",0,"journey"]},"collectible":["hair_curly","hair_spiky","gray","auburn","blond","robe_blue","robe_green","robe_red","robe_purple","robe_star","robe_linen","straw_hat","scarf","laurel","halo_flower","staff","scroll","lamp","pet_fish","pet_lamb","pet_dove","pet_donkey","bg_dawn","bg_galilee","bg_rainbow","bg_zion","bg_garden","bg_stars","hair_pony","hair_side","hair_twin","hair_odango","hair_braid","hair_wave","hair_princess","midnight","rose","lavender","platinum","robe_pink","robe_kitty","robe_pearl","robe_royal","robe_gold","ribbon","star_pin","kitty_band","tiara_pearl","crown_ruby","crown_diamond","neck_pearl","neck_ruby","breastplate","bouquet","harp","scepter","alabaster","kitty_bag","shoe_ribbon","shoe_gold","pet_kitten","pet_kitten_gray","pet_peacock","pet_lion","bg_sakura","bg_kitty","bg_palace","bg_jerusalem","belt_bronze","belt_silver","belt_gold","chest_bronze","chest_silver","chest_gold","feet_bronze","feet_silver","feet_gold","shield_bronze","shield_silver","shield_gold","helmet_bronze","helmet_silver","helmet_gold","sword_bronze","sword_silver","sword_gold"],"treasures":["robe_star","laurel","halo_flower","bg_stars","hair_princess","platinum","robe_pearl","robe_royal","robe_gold","tiara_pearl","crown_ruby","crown_diamond","neck_ruby","breastplate","harp","scepter","shoe_gold","pet_peacock","pet_lion","bg_palace","bg_jerusalem","belt_gold","chest_gold","feet_gold","shield_gold","helmet_gold","sword_gold"],"deals":{"rules":{"small":2,"smallOff":30,"big":1,"bigOff":20},"small":["hair_curly","hair_spiky","gray","auburn","blond","robe_blue","robe_green","robe_red","robe_purple","straw_hat","scarf","pet_fish","pet_lamb","pet_dove","pet_donkey","bg_dawn","bg_galilee","bg_rainbow","bg_zion","hair_pony","hair_side","hair_twin","hair_odango","hair_braid","hair_wave","midnight","rose","lavender","robe_pink","robe_kitty","ribbon","star_pin","kitty_band","neck_pearl","bouquet","alabaster","kitty_bag","shoe_ribbon","pet_kitten","pet_kitten_gray","bg_sakura","bg_kitty"],"big":["robe_star","hair_princess","platinum","robe_pearl","robe_royal","robe_gold","tiara_pearl","crown_ruby","crown_diamond","neck_ruby","breastplate","harp","scepter","shoe_gold","pet_peacock","pet_lion","bg_palace","bg_jerusalem"]},"look":{"skin":"s1","hair":"hair_short","hairColor":"black","robe":"robe_brown","head":"","handR":"","handL":"","chest":"","belt":"","feet":"","pet":"","bg":""},"badges":[["first",20],["streak3",30],["streak7",60],["streak30",200],["perfect1",30],["perfect10",150],["quests10",50],["quests50",200],["reflect10",60],["read7",60],["read30",200],["nt",300],["bible",1000],["journey1",100],["journey3",300],["collect10",50],["collect25",150],["collect50",400],["treasure1",80]],"levelTitles":[[30,"반석"],[20,"등대"],[15,"일꾼"],[10,"제자"],[5,"순례자"],[1,"새싹"]],"bible":[50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22]};
// </GAME_CONF>

const GAME_SHEET = 'Game';
const GAME_HEADERS = ['user_sub', 'email', 'name', 'state_json', 'updated_at'];
const GAME_NICK_MAX = 12;
const GAME_KEEP_STAMPS = 400;

function gameToday() {
  return todayString();
}

function handleGame(action, body) {
  let user;
  try {
    user = body.session ? verifySession(body.session) : verifyIdToken(body.id_token);
  } catch (err) {
    return authError(err);
  }
  try {
    if (action === 'game_board') return gameBoard(user);
    if (action === 'game_quest_board') return gameQuestBoard(user, body);
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const sh = getGameSheet();
      const found = gameLoad(sh, user);
      const st = found.state;
      const today = gameToday();
      const events = [];
      let out = {};
      if (action === 'game_get') out = {};
      else if (action === 'game_equip') gameEquip(st, body.look);
      else if (action === 'game_buy') out = gameBuy(st, String(body.item || ''), events);
      else if (action === 'game_journey') gameSelectJourney(st, String(body.key || ''));
      else if (action === 'game_profile') gameProfile(st, body);
      else if (action === 'game_quiz') out = gameQuiz(st, body, today, events);
      else if (action === 'game_reflect') out = gameReflect(st, user, body, today, events);
      else if (action === 'game_read') out = gameRead(st, body, today, events);
      else if (action === 'game_chapter') out = gameChapter(st, body);
      else return { ok: false, error: '알 수 없는 작업입니다.' };
      if (action !== 'game_get' || found.isNew) gameSave(sh, found.row, user, st);
      return Object.assign({ ok: true, state: gameView(st, today), events: events }, out);
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function getGameSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(GAME_SHEET);
  if (!sh) {
    sh = ss.insertSheet(GAME_SHEET);
    sh.getRange(1, 1, 1, GAME_HEADERS.length).setValues([GAME_HEADERS]);
    sh.getRange(1, 1, sh.getMaxRows(), GAME_HEADERS.length).setNumberFormat('@');
  }
  return sh;
}

function gameNewState() {
  const inv = Object.keys(GAME_CONF.items).filter(function (id) {
    return GAME_CONF.items[id][2] === 'start';
  });
  const prog = {};
  Object.keys(GAME_CONF.journeys).forEach(function (k) {
    prog[k] = 0;
  });
  return {
    v: 1,
    xp: 0,
    talents: 0,
    look: Object.assign({}, GAME_CONF.look),
    inv: inv,
    streak: 0,
    best: 0,
    last: '',
    stamps: [],
    freeze: 0,
    week: { key: '', xp: 0 },
    daily: { day: '', n: 0 },
    quizzes: {},
    records: {},
    reflects: {},
    readDays: {},
    bible: [],
    journey: { cur: '', prog: prog, done: [] },
    badges: [],
    titles: [],
    title: '',
    nick: '',
    stats: { quests: 0, perfect: 0, reflects: 0, reads: 0 },
  };
}

function gameLoad(sh, user) {
  const last = sh.getLastRow();
  if (last >= 2) {
    const vals = sh.getRange(2, 1, last - 1, 4).getValues();
    for (let i = 0; i < vals.length; i++) {
      if (String(vals[i][0]) === user.sub) {
        const saved = parseJsonObject(vals[i][3]);
        const st = Object.assign(gameNewState(), saved);
        st.journey = Object.assign(gameNewState().journey, saved.journey || {});
        st.journey.prog = Object.assign(gameNewState().journey.prog, (saved.journey && saved.journey.prog) || {});
        st.stats = Object.assign(gameNewState().stats, saved.stats || {});
        st.look = Object.assign({}, GAME_CONF.look, saved.look || {});
        return { row: i + 2, state: st, isNew: false };
      }
    }
  }
  return { row: 0, state: gameNewState(), isNew: true };
}

function gameSave(sh, row, user, st) {
  if (st.stamps.length > GAME_KEEP_STAMPS) st.stamps = st.stamps.slice(-GAME_KEEP_STAMPS);
  const text = JSON.stringify(st);
  if (text.length > MAX_CELL) throw new Error('게임 기록이 너무 커졌습니다.');
  const values = [[user.sub, user.email || '', user.name || '', text, new Date().toISOString()]];
  if (row) sh.getRange(row, 1, 1, GAME_HEADERS.length).setValues(values);
  else sh.appendRow(values[0]);
}

/* 날짜 계산 (yyyy-MM-dd) */
function gameDayNum(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ''));
  return m ? Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000) : NaN;
}
function gameWeekKey(day) {
  const n = gameDayNum(day);
  const dow = (new Date(n * 86400000).getUTCDay() + 6) % 7; // 월요일 = 0
  return new Date((n - dow) * 86400000).toISOString().slice(0, 10);
}
function gameLevel(xp) {
  return Math.max(1, Math.floor((1 + Math.sqrt(1 + (8 * Math.max(0, xp)) / 100)) / 2));
}
function gameLevelTitle(lv) {
  const t = GAME_CONF.levelTitles.filter(function (x) {
    return lv >= x[0];
  })[0];
  return t ? t[1] : '새싹';
}
function gameMult(streak) {
  const s = GAME_CONF.streak.filter(function (x) {
    return streak >= x[0];
  })[0];
  return s ? s[1] : 1;
}
function gameOwn(st, id) {
  if (st.inv.indexOf(id) < 0) st.inv.push(id);
}

/* 그날 첫 도장: 연속 일수 · 안식 쿠폰 · 다시 돌아옴 · 7일마다 보너스 */
// 내일 말씀을 미리 읽었으면 today 에 내일 날짜를 넣어 부르고, 실제 오늘은 now 로 줍니다 (주간 점수는 오늘 것으로)
function gameStamp(st, today, events, now) {
  if (st.last && gameDayNum(st.last) >= gameDayNum(today)) return false;
  const gap = st.last ? gameDayNum(today) - gameDayNum(st.last) : 0;
  if (!st.last) st.streak = 1;
  else if (gap === 1) st.streak += 1;
  else {
    const missed = gap - 1;
    if (missed > 0 && missed <= st.freeze) {
      st.freeze -= missed;
      st.streak += 1;
      events.push({ type: 'freeze', used: missed });
    } else {
      st.streak = 1;
      if (gap >= 3) {
        st.talents += GAME_CONF.rules.talent.comeback;
        events.push({ type: 'comeback', talents: GAME_CONF.rules.talent.comeback });
      }
    }
  }
  st.last = today;
  st.stamps.push(today);
  st.best = Math.max(st.best, st.streak);
  const talents = Math.round(GAME_CONF.rules.talent.stamp * gameMult(st.streak));
  events.push({ type: 'stamp', day: today, streak: st.streak, talents: talents, xp: GAME_CONF.rules.xp.stamp });
  gameGain(st, GAME_CONF.rules.xp.stamp, talents, now || today, events);
  if (st.streak % 7 === 0) {
    st.talents += GAME_CONF.rules.talent.week;
    events.push({ type: 'week', streak: st.streak, talents: GAME_CONF.rules.talent.week });
  }
  return true;
}

/* 경험치 · 달란트 더하기 → 주간 점수 · 레벨 · 여정 진행 */
function gameGain(st, xp, talents, today, events) {
  const before = gameLevel(st.xp);
  st.xp += xp;
  st.talents += talents;
  const wk = gameWeekKey(today);
  if (st.week.key !== wk) st.week = { key: wk, xp: 0 };
  st.week.xp += xp;
  const after = gameLevel(st.xp);
  if (after > before) events.push({ type: 'level', level: after, title: gameLevelTitle(after) });
  gameAdvanceJourney(st, xp, events);
}

function gameJourneySteps(key, prog) {
  const j = GAME_CONF.journeys[key];
  return Math.min(j.steps, Math.floor((prog || 0) / j.xpPerStep));
}

function gameAdvanceJourney(st, xp, events) {
  const key = st.journey.cur;
  if (!key || !GAME_CONF.journeys[key] || st.journey.done.indexOf(key) >= 0) return;
  const j = GAME_CONF.journeys[key];
  const beforeSteps = gameJourneySteps(key, st.journey.prog[key]);
  st.journey.prog[key] = Math.min(j.steps * j.xpPerStep, (st.journey.prog[key] || 0) + xp);
  const afterSteps = gameJourneySteps(key, st.journey.prog[key]);
  for (let s = beforeSteps + 1; s <= afterSteps; s++) {
    const item = key === 'armor' ? GAME_CONF.armor[s - 1] : '';
    const reward = j.rewards[String(s)] || '';
    if (item) gameOwn(st, item);
    if (reward) gameOwn(st, reward);
    events.push({ type: 'step', journey: key, step: s, steps: j.steps, item: item, reward: reward });
  }
  if (afterSteps >= j.steps && st.journey.done.indexOf(key) < 0) {
    st.journey.done.push(key);
    if (st.titles.indexOf(j.title) < 0) st.titles.push(j.title);
    st.journey.cur = '';
    events.push({ type: 'journey', journey: key, title: j.title });
  }
}

function gameBadges(st, events) {
  const has = {
    first: st.stats.quests >= 1,
    streak3: st.streak >= 3,
    streak7: st.streak >= 7,
    streak30: st.streak >= 30,
    perfect1: st.stats.perfect >= 1,
    perfect10: st.stats.perfect >= 10,
    quests10: st.stats.quests >= 10,
    quests50: st.stats.quests >= 50,
    reflect10: st.stats.reflects >= 10,
    read7: (st.stats.reads || 0) >= 7,
    read30: (st.stats.reads || 0) >= 30,
    nt: st.bible.length >= 260 && gameBibleDone(st, 40),
    bible: st.bible.length >= 1189 && gameBibleDone(st, 1),
    journey1: st.journey.done.length >= 1,
    journey3: st.journey.done.length >= 3,
    collect10: gameCollected(st) >= 10,
    collect25: gameCollected(st) >= 25,
    collect50: gameCollected(st) >= 50,
    treasure1: GAME_CONF.treasures.some(function (id) { return st.inv.indexOf(id) >= 0; }),
  };
  GAME_CONF.badges.forEach(function (b) {
    if (has[b[0]] && st.badges.indexOf(b[0]) < 0) {
      st.badges.push(b[0]);
      st.talents += b[1];
      events.push({ type: 'badge', id: b[0], talents: b[1] });
    }
  });
}

/* 옷 갈아입기: 가진 아이템만, 칸이 맞아야 합니다 */
function gameEquip(st, look) {
  if (!look || typeof look !== 'object') throw new Error('옷장 정보가 올바르지 않습니다.');
  const next = Object.assign({}, st.look);
  Object.keys(GAME_CONF.look).forEach(function (slot) {
    if (!(slot in look)) return;
    const id = String(look[slot] || '');
    if (!id) {
      if (['skin', 'hair', 'hairColor', 'robe'].indexOf(slot) >= 0) throw new Error('이 칸은 비워 둘 수 없습니다.');
      next[slot] = '';
      return;
    }
    const it = GAME_CONF.items[id];
    if (!it || it[0] !== slot) throw new Error('이 칸에 입을 수 없는 아이템입니다.');
    if (st.inv.indexOf(id) < 0) throw new Error('아직 가지고 있지 않은 아이템입니다.');
    next[slot] = id;
  });
  st.look = next;
}

function gameBuy(st, id, events) {
  if (id === 'freeze') {
    if (st.freeze >= GAME_CONF.rules.freezeMax) throw new Error('안식 쿠폰은 ' + GAME_CONF.rules.freezeMax + '장까지 가질 수 있습니다.');
    if (st.talents < GAME_CONF.rules.freezePrice) throw new Error('달란트가 부족합니다.');
    st.talents -= GAME_CONF.rules.freezePrice;
    st.freeze += 1;
    events.push({ type: 'buy', item: 'freeze' });
    return { bought: 'freeze' };
  }
  const it = GAME_CONF.items[id];
  if (!it || it[2] !== 'shop') throw new Error('상점에서 살 수 없는 아이템입니다.');
  if (st.inv.indexOf(id) >= 0) throw new Error('이미 가지고 있습니다.');
  if (!gameNeedMet(st, it[3])) throw new Error(gameNeedText(it[3]) + ' 살 수 있는 아이템입니다.');
  const off = gameDeals(gameWeekKey(gameToday()))[id] || 0;
  const price = gameDealPrice(it[1], off);
  if (st.talents < price) throw new Error('달란트가 부족합니다.');
  st.talents -= price;
  gameOwn(st, id);
  events.push({ type: 'buy', item: id, price: price, off: off });
  gameBadges(st, events);
  return { bought: id, price: price };
}

/* 아이템 조건: 'lv10' = 레벨 10 이상 · 'b:perfect10' = 그 업적이 있어야 */
function gameNeedMet(st, need) {
  if (!need) return true;
  let m = /^lv(\d+)$/.exec(need);
  if (m) return gameLevel(st.xp) >= Number(m[1]);
  m = /^b:(\w+)$/.exec(need);
  if (m) return st.badges.indexOf(m[1]) >= 0;
  return false;
}
function gameNeedText(need) {
  const m = /^lv(\d+)$/.exec(need || '');
  return m ? '레벨 ' + m[1] + '부터' : '업적을 받아야';
}
/* 이번 주 특가 (docs/game-data.js 의 weeklyDeals 와 같은 계산) */
function gameDealHash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
function gameDealPick(pool, n, seed) {
  const out = [];
  let k = 0;
  while (out.length < Math.min(n, pool.length) && k < 50) {
    const id = pool[(seed + k * 7919) % pool.length];
    if (out.indexOf(id) < 0) out.push(id);
    k += 1;
  }
  return out;
}
function gameDeals(weekKey) {
  const d = GAME_CONF.deals;
  const seed = gameDealHash(String(weekKey || ''));
  const out = {};
  gameDealPick(d.small, d.rules.small, seed).forEach(function (id) { out[id] = d.rules.smallOff; });
  gameDealPick(d.big, d.rules.big, seed >>> 3).forEach(function (id) { out[id] = d.rules.bigOff; });
  return out;
}
function gameDealPrice(price, off) {
  return off ? Math.max(5, Math.round((price * (100 - off)) / 100 / 5) * 5) : price;
}
function gameCollected(st) {
  return GAME_CONF.collectible.filter(function (id) { return st.inv.indexOf(id) >= 0; }).length;
}

function gameSelectJourney(st, key) {
  if (!GAME_CONF.journeys[key]) throw new Error('여정을 찾을 수 없습니다.');
  if (st.journey.done.indexOf(key) >= 0) throw new Error('이미 완주한 여정입니다.');
  st.journey.cur = key;
}

function gameProfile(st, body) {
  if ('nick' in body) st.nick = cleanEditText(body.nick, GAME_NICK_MAX);
  if ('title' in body) {
    const t = String(body.title || '');
    if (t && st.titles.indexOf(t) < 0 && t !== gameLevelTitle(gameLevel(st.xp))) throw new Error('아직 받지 않은 칭호입니다.');
    st.title = t;
  }
}

/* 빈칸 정답 비교: 띄어쓰기 · 문장부호 무시 (scripts/lib/ai.mjs 의 blankKey 와 같은 규칙) */
function gameBlankKey(s) {
  return String(s || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s.,!?·~'"“”‘’()\[\]{}<>「」『』:;\-_/]/g, '');
}

/* ---------- 그날 설교 직접 넣기 (관리 화면) ---------- */
// body: { date: 'YYYY-MM-DD', url: 유튜브 주소 또는 영상 ID (비우면 연결 해제 → 다음 자동 실행이 다시 찾음) }
function dailyDawnSet(body) {
  const date = String(body.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: '날짜가 올바르지 않습니다.' };
  const raw = String(body.url || '').trim();
  const vid = raw ? parseVideoId(raw) : '';
  if (raw && !vid) return { ok: false, error: '유튜브 영상 주소가 올바르지 않습니다.' };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('Daily');
  if (!sh) {
    sh = ss.insertSheet('Daily');
    sh.getRange(1, 1, 1, 13).setValues([['date', 'refs', 'status', 'passages_json', 'qt_json', 'study_json', 'group_json', 'quiz_json', 'videos_json', 'updated_at', 'note', 'commentary_json', 'dawn_json']]);
  }
  const head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
  let cDawn = head.indexOf('dawn_json');
  if (cDawn < 0) {
    // 옛 Daily 탭: 맨 뒤에 dawn_json 열을 만듭니다 (동기화가 쓰는 열 순서와 맞추려고 commentary_json 도 없으면 먼저)
    if (head.indexOf('commentary_json') < 0) head.push('commentary_json');
    head.push('dawn_json');
    sh.getRange(1, 1, 1, head.length).setValues([head]);
    cDawn = head.indexOf('dawn_json');
  }
  const cDate = head.indexOf('date');
  const last = sh.getLastRow();
  let row = 0;
  if (last >= 2) {
    const dates = sh.getRange(2, cDate + 1, last - 1, 1).getValues();
    for (let i = 0; i < dates.length; i++) if (dailyCellText(dates[i][0]) === date) { row = i + 2; break; }
  }
  const value = vid ? JSON.stringify({ video_id: vid, title: youtubeTitle(vid), manual: true, at: new Date().toISOString() }) : '';
  if (!row) {
    if (!vid) return { ok: true, date: date, cleared: true };
    const arr = head.map(function () { return ''; });
    arr[cDate] = date;
    arr[cDawn] = value;
    const cNote = head.indexOf('note');
    if (cNote >= 0) arr[cNote] = '새벽기도 영상만 먼저 연결';
    sh.appendRow(arr);
  } else {
    sh.getRange(row, cDawn + 1, 1, 1).setValues([[value]]);
  }
  // 사이트에 바로 반영 (시트 내용 내보내기만)
  return { ok: true, date: date, video_id: vid, cleared: !vid, dispatched: tryDispatch('none') };
}

function dailyCellText(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'America/Toronto', 'yyyy-MM-dd');
  return String(v === undefined || v === null ? '' : v);
}
function gameQuizLists(quiz) {
  return {
    mc: Array.isArray(quiz.multiple_choice) ? quiz.multiple_choice : [],
    fb: Array.isArray(quiz.fill_blank) ? quiz.fill_blank : [],
    wa: Array.isArray(quiz.word_answer) ? quiz.word_answer : [],
  };
}

function gameDailyQuiz(id) {
  const m = /^bible-(\d{4})(\d{2})(\d{2})$/.exec(id);
  if (!m) throw new Error('퀴즈를 찾을 수 없습니다.');
  const date = m[1] + '-' + m[2] + '-' + m[3];
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Daily');
  if (!sh || sh.getLastRow() < 2) throw new Error('이 날의 말씀 퀴즈가 아직 준비되지 않았습니다.');
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const cDate = head.indexOf('date');
  const cQuiz = head.indexOf('quiz_json');
  if (cDate < 0 || cQuiz < 0) throw new Error('Daily 탭 형식이 올바르지 않습니다.');
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, head.length).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (dailyCellText(rows[i][cDate]) === date) {
      const quiz = parseJsonObject(rows[i][cQuiz]);
      return gameQuizLists(quiz);
    }
  }
  throw new Error('이 날의 말씀 퀴즈가 아직 준비되지 않았습니다.');
}

const GAME_NO_NICK = '이름 없는 순례자'; // 누구나 쓰는 곳이라 순위에는 별명만 보입니다 (구글 이름 · 이메일은 내보내지 않음)
const GAME_KEEP_RECORDS = 200;

/* 퀘스트 점수: docs/game-data.js 의 questScore 와 같은 식입니다 (선택한 값은 GAME_CONF.score) */
function gameClampMs(ms) {
  const Q = GAME_CONF.score;
  const t = Math.round(Number(ms));
  return Math.min(Q.maxMs, Math.max(Q.minMs, isFinite(t) && t > 0 ? t : Q.maxMs));
}
function gameQuestPoints(ok, ms, kind, combo) {
  if (!ok) return { base: 0, speed: 0, combo: 0 };
  const Q = GAME_CONF.score;
  const t = gameClampMs(ms);
  const limit = kind === 'fb' || kind === 'wa' ? Q.limitBlank : Q.limitMc;
  const speed = t <= Q.speedFast ? Q.speedMax : t >= limit ? 0 : Math.round((Q.speedMax * (limit - t)) / (limit - Q.speedFast));
  return { base: Q.base, speed: speed, combo: combo >= 2 ? Q.comboStep * Math.min(combo - 1, Q.comboCap) : 0 };
}
function gameQuestScore(oks, msList, kinds) {
  let combo = 0;
  const out = { base: 0, speed: 0, combo: 0, perfect: 0, total: 0, ms: 0, right: 0 };
  oks.forEach(function (ok, i) {
    combo = ok ? combo + 1 : 0;
    const p = gameQuestPoints(ok, msList[i], kinds[i], combo);
    out.base += p.base;
    out.speed += p.speed;
    out.combo += p.combo;
    out.right += ok ? 1 : 0;
    out.ms += gameClampMs(msList[i]);
  });
  if (oks.length && out.right === oks.length) out.perfect = GAME_CONF.score.perfect;
  out.total = out.base + out.speed + out.combo + out.perfect;
  return out;
}
/* 이번 주(월요일 시작)에 처음 푼 퀘스트들의 점수 합 */
function gameWeekScore(st, wk) {
  let sum = 0;
  const rec = st.records || {};
  Object.keys(rec).forEach(function (k) {
    if (rec[k] && rec[k].at && gameWeekKey(rec[k].at) === wk) sum += Number(rec[k].sc) || 0;
  });
  return sum;
}
/* 이 퀘스트의 순위 (처음 푼 기록 기준: 점수 높은 순, 같으면 빠른 순) */
function gameQuestBoard(user, body) {
  const id = checkVideoId(body.video_id);
  const sh = getGameSheet();
  const last = sh.getLastRow();
  const list = [];
  if (last >= 2) {
    sh.getRange(2, 1, last - 1, 4).getValues().forEach(function (r) {
      const st = Object.assign(gameNewState(), parseJsonObject(r[3]));
      const rec = st.records && st.records[id];
      if (!rec) return;
      list.push({
        me: String(r[0]) === user.sub,
        name: st.nick || GAME_NO_NICK,
        look: Object.assign({}, GAME_CONF.look, st.look || {}),
        sc: Number(rec.sc) || 0,
        s: Number(rec.s) || 0,
        t: Number(rec.t) || 0,
        ms: Number(rec.ms) || 0,
      });
    });
  }
  list.sort(function (a, b) { return b.sc - a.sc || a.ms - b.ms; });
  return { ok: true, id: id, count: list.length, players: list.slice(0, 10) };
}

/** 화면에서 푼 순서(0..n-1 의 순열). 올바르지 않으면 null (번호 순서로 계산) */
function gameQuestOrder(order, n) {
  if (!Array.isArray(order) || order.length !== n) return null;
  const seen = {};
  for (let i = 0; i < order.length; i++) {
    const v = Number(order[i]);
    if (!Number.isInteger(v) || v < 0 || v >= n || seen[v]) return null;
    seen[v] = true;
  }
  return order.map(Number);
}

function gameQuiz(st, body, today, events) {
  const videoId = checkVideoId(body.video_id);
  const quiz = gameDailyQuiz(videoId);
  const total = quiz.mc.length + quiz.fb.length + quiz.wa.length;
  if (!total) throw new Error('아직 퀴즈가 없습니다.');
  const mcAns = Array.isArray(body.mc) ? body.mc : [];
  const fbAns = Array.isArray(body.fb) ? body.fb : [];
  const waAns = Array.isArray(body.wa) ? body.wa : [];
  if (mcAns.length !== quiz.mc.length || fbAns.length !== quiz.fb.length || waAns.length !== quiz.wa.length) throw new Error('모든 문제에 답한 뒤 제출해 주세요.');
  const mcOk = quiz.mc.map(function (q, i) {
    return Number(mcAns[i]) === Number(q.answer_index);
  });
  const typedOk = function (list, answers) {
    return list.map(function (q, i) {
      const got = gameBlankKey(String(answers[i] || '').slice(0, 80));
      if (!got) return false;
      const accept = [q.answer].concat(Array.isArray(q.accept) ? q.accept : []);
      return accept.some(function (a) {
        return gameBlankKey(a) === got;
      });
    });
  };
  const fbOk = typedOk(quiz.fb, fbAns);
  const waOk = typedOk(quiz.wa, waAns);
  const mcRight = mcOk.filter(Boolean).length;
  const fbRight = fbOk.filter(Boolean).length;
  const waRight = waOk.filter(Boolean).length;
  const right = mcRight + fbRight + waRight;
  // 퀘스트 점수 (순위용): 정답 + 빠른 정답 + 연속 정답 + 만점. 걸린 시간(ms)은 화면에서 받아 범위만 맞춰 씁니다.
  // 문제는 객관식 → 빈칸 → 단답식 순으로 번호를 매기고(ms 도 같은 번호), 화면에서 푼 순서(order)대로 연속 정답을 셉니다.
  let oks = mcOk.concat(fbOk, waOk);
  let kinds = quiz.mc.map(function () { return 'mc'; }).concat(quiz.fb.map(function () { return 'fb'; }), quiz.wa.map(function () { return 'wa'; }));
  const msIn = Array.isArray(body.ms) ? body.ms : [];
  let msList = oks.map(function (_, i) { return msIn[i]; });
  const order = gameQuestOrder(body.order, oks.length);
  if (order) {
    oks = order.map(function (i) { return oks[i]; });
    kinds = order.map(function (i) { return kinds[i]; });
    msList = order.map(function (i) { return msList[i]; });
  }
  const score = gameQuestScore(oks, msList, kinds);
  const perfect = right === total;
  const passed = right >= Math.ceil(total * GAME_CONF.rules.passRate);
  if (st.daily.day !== today) st.daily = { day: today, n: 0 };
  const already = !!st.quizzes[videoId];
  const scored = !already && st.daily.n < GAME_CONF.rules.dailyScored;
  let stamped = false;
  if (passed) stamped = gameStamp(st, today, events);
  let xp = 0;
  let talents = 0;
  if (scored) {
    const r = GAME_CONF.rules;
    const mult = gameMult(st.streak);
    xp = mcRight * r.xp.mc + (fbRight + waRight) * r.xp.blank + (perfect ? r.xp.perfect : 0);
    talents = Math.round((mcRight * r.talent.mc + (fbRight + waRight) * r.talent.blank + (perfect ? r.talent.perfect : 0)) * mult);
    st.daily.n += 1;
    st.quizzes[videoId] = { s: right, t: total, at: today };
    st.stats.quests += 1;
    if (perfect) st.stats.perfect += 1;
    gameGain(st, xp, talents, today, events);
  }
  // 순위에 올라가는 기록은 "처음 푼 한 번"만 (다시 풀어도 점수가 바뀌지 않아서 신중하게, 공정하게)
  if (!st.records) st.records = {};
  const firstRecord = !st.records[videoId];
  if (firstRecord) {
    st.records[videoId] = { sc: score.total, s: right, t: total, ms: score.ms, at: today };
    const keys = Object.keys(st.records);
    if (keys.length > GAME_KEEP_RECORDS) keys.slice(0, keys.length - GAME_KEEP_RECORDS).forEach(function (k) { delete st.records[k]; });
  }
  gameBadges(st, events);
  return {
    result: {
      score: score,
      record: st.records[videoId] || null,
      firstRecord: firstRecord,
      scored: scored,
      already: already,
      capped: !already && !scored,
      right: right,
      total: total,
      perfect: perfect,
      passed: passed,
      stamped: stamped,
      xp: xp,
      talents: talents,
      mult: gameMult(st.streak),
      mc: mcOk,
      fb: fbOk,
      wa: waOk,
    },
  };
}

/* 묵상 퀘스트: QT 묵상 질문에 내 답을 적었으면(모두 합쳐 30자 이상) 날마다 한 번 */
function gameReflect(st, user, body, today, events) {
  const videoId = checkVideoId(body.video_id);
  if (st.reflects[videoId]) return { result: { already: true } };
  const sh = getNotesSheet();
  const row = findNoteRow(sh, user.sub, videoId);
  const fields = row ? parseJsonObject(sh.getRange(row, 8, 1, 1).getValues()[0][0]) : {};
  let len = 0;
  Object.keys(fields).forEach(function (k) {
    if (/^qt\.q\./.test(k)) len += String(fields[k] || '').trim().length;
  });
  if (len < 30) throw new Error('묵상 질문에 내 답을 조금 더 적어 주세요. (모두 합쳐 30자 이상)');
  st.reflects[videoId] = today;
  st.stats.reflects += 1;
  const stamped = gameStamp(st, today, events);
  const r = GAME_CONF.rules;
  const talents = Math.round(r.talent.reflect * gameMult(st.streak));
  gameGain(st, r.xp.reflect, talents, today, events);
  gameBadges(st, events);
  return { result: { already: false, stamped: stamped, xp: r.xp.reflect, talents: talents } };
}

/* ---------- 오늘의 말씀 읽기 · 성경일독표 ---------- */
// 일독표 칸 "41:10" = 마가복음 10장 (책 번호 1~66 : 장)
function gameChapterOk(key) {
  const m = /^(\d{1,2}):(\d{1,3})$/.exec(String(key || ''));
  if (!m) return false;
  const book = Number(m[1]);
  const ch = Number(m[2]);
  return book >= 1 && book <= 66 && ch >= 1 && ch <= GAME_CONF.bible[book - 1];
}
function gameAddChapters(st, keys) {
  let added = 0;
  (Array.isArray(keys) ? keys : []).slice(0, 30).forEach(function (k) {
    const key = String(k);
    if (gameChapterOk(key) && st.bible.indexOf(key) < 0) {
      st.bible.push(key);
      added += 1;
    }
  });
  return added;
}

/* 말씀 읽기 완료: 그날 분량의 장들이 일독표에 체크되고, 날마다 한 번 경험치 · 달란트 · 도장 */
function gameRead(st, body, today, events) {
  const date = String(body.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(gameDayNum(date))) throw new Error('날짜가 올바르지 않습니다.');
  if (gameDayNum(date) > gameDayNum(today) + 1) throw new Error('아직 오지 않은 날의 말씀입니다.'); // 내일 것까지 미리
  const added = gameAddChapters(st, body.chapters);
  if (st.readDays[date]) {
    gameBadges(st, events);
    return { result: { already: true, added: added } };
  }
  st.readDays[date] = today;
  st.stats.reads = (st.stats.reads || 0) + 1;
  let stamped = gameStamp(st, today, events);
  // 오늘 것과 내일 것을 모두 읽었으면 내일 도장도 미리 찍어서, 내일 못 들어와도 연속 기록이 이어집니다
  const tomorrow = Utilities.formatDate(new Date((gameDayNum(today) + 1) * 86400000), 'UTC', 'yyyy-MM-dd');
  if (st.readDays[today] && st.readDays[tomorrow] && gameStamp(st, tomorrow, events, today)) stamped = true;
  const r = GAME_CONF.rules;
  const talents = Math.round(r.talent.read * gameMult(st.streak));
  gameGain(st, r.xp.read, talents, today, events);
  gameBadges(st, events);
  return { result: { already: false, added: added, stamped: stamped, xp: r.xp.read, talents: talents } };
}

/* 일독표를 손으로 체크하거나 지우기 */
function gameChapter(st, body) {
  const key = String(body.key || '');
  if (!gameChapterOk(key)) throw new Error('성경 장 정보가 올바르지 않습니다.');
  const i = st.bible.indexOf(key);
  if (body.on === false || body.on === 'false') {
    if (i >= 0) st.bible.splice(i, 1);
  } else if (i < 0) st.bible.push(key);
  return {};
}

function gameBibleDone(st, fromBook) {
  for (let b = fromBook; b <= 66; b++) {
    for (let ch = 1; ch <= GAME_CONF.bible[b - 1]; ch++) if (st.bible.indexOf(b + ':' + ch) < 0) return false;
  }
  return true;
}

/* 화면에 보낼 모습 (계산한 값 덧붙임) */
function gameView(st, today) {
  const lv = gameLevel(st.xp);
  const daily = st.daily.day === today ? st.daily.n : 0;
  const wk = gameWeekKey(today);
  // 어제도 오늘도 도장이 없으면(그리고 쿠폰으로도 못 이으면) 연속 기록이 끊긴 것으로 보여 줍니다
  let streak = st.streak;
  if (st.last && st.last !== today) {
    const gap = gameDayNum(today) - gameDayNum(st.last);
    if (gap - 1 > st.freeze) streak = 0;
  }
  return {
    xp: st.xp,
    talents: st.talents,
    level: lv,
    levelTitle: gameLevelTitle(lv),
    look: st.look,
    inv: st.inv,
    streak: streak,
    best: st.best,
    stampedToday: !!st.last && gameDayNum(st.last) >= gameDayNum(today),
    stamps: st.stamps.slice(-62),
    freeze: st.freeze,
    weekXp: st.week.key === wk ? st.week.xp : 0,
    dailyLeft: Math.max(0, GAME_CONF.rules.dailyScored - daily),
    mult: gameMult(Math.max(1, streak)),
    quizzes: st.quizzes,
    records: st.records || {},
    weekScore: gameWeekScore(st, wk),
    collect: gameCollected(st),
    deals: gameDeals(wk),
    reflects: st.reflects,
    readDays: st.readDays,
    bible: st.bible,
    journey: st.journey,
    badges: st.badges,
    titles: st.titles,
    title: st.title,
    nick: st.nick,
    stats: st.stats,
    today: today,
  };
}

/* 이번 주 순위: 위에서 30명과 나 */
function gameBoard(user) {
  const sh = getGameSheet();
  const last = sh.getLastRow();
  const today = gameToday();
  const wk = gameWeekKey(today);
  const players = [];
  if (last >= 2) {
    sh.getRange(2, 1, last - 1, 4)
      .getValues()
      .forEach(function (r) {
        const st = Object.assign(gameNewState(), parseJsonObject(r[3]));
        const v = gameView(st, today);
        players.push({
          me: String(r[0]) === user.sub,
          name: st.nick || GAME_NO_NICK,
          level: v.level,
          title: st.title || v.levelTitle,
          xp: st.xp,
          weekXp: st.week.key === wk ? st.week.xp : 0,
          weekScore: gameWeekScore(st, wk),
          collect: gameCollected(st),
          streak: v.streak,
          look: Object.assign({}, GAME_CONF.look, st.look || {}),
          stampedToday: v.stampedToday,
        });
      });
  }
  players.sort(function (a, b) {
    return b.weekXp - a.weekXp || b.xp - a.xp;
  });
  return { ok: true, players: players.filter(function (p, i) { p.rank = i + 1; return i < 30 || p.me; }), week: wk };
}

/* ---------- 성경일독 설정과 내용 고치기 (관리 화면) ----------
   설정은 Settings 탭(year_open · year_channels · year_music · year_ai_model · dawn_playlist),
   날마다의 설명 · 퀴즈 · 질문은 Year 탭에 한 줄씩. 저장하면 GitHub 에 "사이트에 반영"을 요청합니다. */

const YEAR_SHEET = 'Year';
const YEAR_HEADERS = ['date', 'guide_json', 'by', 'updated_at', 'note'];
const YEAR_OPEN_DEFAULT = '2026-12-29';
const YEAR_MODEL_PATTERN = /^gemini-[\w.-]{2,60}$/;

function yearSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(YEAR_SHEET);
  if (!sh) {
    sh = ss.insertSheet(YEAR_SHEET);
    sh.getRange(1, 1, 1, YEAR_HEADERS.length).setValues([YEAR_HEADERS]);
    sh.getRange(1, 1, sh.getMaxRows(), YEAR_HEADERS.length).setNumberFormat('@');
  }
  return sh;
}

function yearOpenAt() {
  const v = readSettingsMap().year_open || '';
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : YEAR_OPEN_DEFAULT;
}

function yearGet() {
  const m = readSettingsMap();
  let run = { state: 'unknown' };
  try { run = latestRun(); } catch (err) { run = { state: 'unknown', error: String(err.message || err) }; }
  return {
    ok: true,
    run: run,
    settings: {
      open_at: yearOpenAt(),
      channels: m.year_channels ? parseJsonArray(m.year_channels) : null,
      music: m.year_music ? parseJsonArray(m.year_music) : null,
      ai_model: YEAR_MODEL_PATTERN.test(m.year_ai_model || '') ? m.year_ai_model : '',
      dawn_playlist: m.dawn_playlist || '',
    },
  };
}

function yearSet(body) {
  const writes = [];
  if (body.open_at !== undefined) {
    const d = String(body.open_at || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { ok: false, error: '여는 날짜를 골라 주세요.' };
    writes.push(['year_open', d]);
  }
  if (body.channels !== undefined) {
    const list = (Array.isArray(body.channels) ? body.channels : []).map(function (x) { return cleanEditText(x, 60); }).filter(Boolean).slice(0, 40);
    writes.push(['year_channels', JSON.stringify(list)]);
  }
  if (body.music !== undefined) {
    const list = [];
    (Array.isArray(body.music) ? body.music : []).slice(0, 60).forEach(function (x) {
      const id = parseVideoId(x && x[0]);
      if (id) list.push([id, cleanEditText(x[1], 80) || youtubeTitle(id) || '기도 음악']);
    });
    writes.push(['year_music', JSON.stringify(list)]);
  }
  if (body.ai_model !== undefined) {
    const md = String(body.ai_model || '').trim();
    if (md && !YEAR_MODEL_PATTERN.test(md)) return { ok: false, error: 'AI 모델 이름이 올바르지 않습니다. 예: gemini-3.8-flash' };
    writes.push(['year_ai_model', md]);
  }
  if (body.dawn_playlist !== undefined) {
    const raw = String(body.dawn_playlist || '').trim();
    if (raw && !playlistIdOf(raw)) return { ok: false, error: '재생목록 주소가 올바르지 않습니다. 예: https://youtube.com/playlist?list=PL…' };
    writes.push(['dawn_playlist', raw]);
  }
  writes.forEach(function (w) { writeSetting(w[0], w[1]); });
  return Object.assign(yearGet(), { dispatched: tryDispatch('none') });
}

/** 하루치 내용의 모양 확인 (scripts/lib/year.mjs 의 checkGuide 와 같은 규칙) */
function yearCheckGuide(g) {
  const text = function (v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); };
  if (!g || !text(g.t, 80)) throw new Error('제목이 비어 있습니다.');
  const ch = (Array.isArray(g.ch) ? g.ch : []).map(function (x) {
    const c = { k: text(x.k, 8), w: text(x.w, 120), s: text(x.s, 700), l: (Array.isArray(x.l) ? x.l : []).map(function (p) { return text(p, 1500); }).filter(Boolean).slice(0, 4), v: text(x.v, 40), q: text(x.q, 400) };
    if (!/^\d{1,2}\.\d{1,3}$/.test(c.k) || !c.s) throw new Error('장마다 짧은 설명이 있어야 합니다.');
    return c;
  });
  if (!ch.length) throw new Error('장 설명이 없습니다.');
  const q = (Array.isArray(g.q) ? g.q : []).map(function (x, i) {
    const o = (Array.isArray(x.o) ? x.o : []).map(function (t) { return text(t, 120); });
    const a = Number(x.a);
    if (!text(x.q, 300) || o.length !== 4 || o.some(function (t, j) { return !t || o.indexOf(t) !== j; }) || !(a >= 0 && a <= 3 && a % 1 === 0) || !text(x.y, 400)) throw new Error((i + 1) + '번 문제를 확인해 주세요. (질문, 서로 다른 보기 네 개, 정답, 풀이)');
    return { q: text(x.q, 300), o: o, a: a, y: text(x.y, 400) };
  });
  if (q.length !== 10) throw new Error('퀴즈는 10문제여야 합니다. (지금 ' + q.length + '문제)');
  const th = (Array.isArray(g.th) ? g.th : []).map(function (t) { return text(t, 300); }).filter(Boolean);
  if (th.length !== 2) throw new Error('생각해 보기 질문은 두 개여야 합니다.');
  const w = (Array.isArray(g.w) ? g.w : []).map(function (x) { const p = [text(x && x[0], 40), text(x && x[1], 300)]; return Array.isArray(x) ? p.concat(x.slice(2, 4).map(function (s) { return text(s, 12); }).filter(Boolean)) : p; }).filter(function (x) { return x[0] && x[1]; }).slice(0, 12);
  return { t: text(g.t, 80), ch: ch, w: w, q: q, th: th };
}

function yearGuideSave(body) {
  const date = String(body.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: '날짜가 올바르지 않습니다.' };
  const guide = yearCheckGuide(body.guide);
  const sh = yearSheet();
  const last = sh.getLastRow();
  let row = 0;
  if (last >= 2) {
    const dates = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < dates.length; i++) if (dailyCellText(dates[i][0]) === date) { row = i + 2; break; }
  }
  sh.getRange(row || Math.max(2, last + 1), 1, 1, YEAR_HEADERS.length).setNumberFormat('@').setValues([[date, JSON.stringify(guide), 'admin', new Date().toISOString(), '관리 화면에서 고침']]);
  return { ok: true, date: date, dispatched: tryDispatch('none') };
}

/* ---------- 성경일독 알림 (Alarms 탭) ----------
   사람마다 한 줄: 켬/끔 · 시각 · 받을 기기들. 내용 없는 웹 푸시만 보내고, 무슨 본문인지는 기기(docs/sw.js)가 찾아 보여 줍니다.
   다음으로 울릴 시각에 alarmTick 을 한 번 예약하고, 울린 뒤 다음 시각을 다시 예약합니다. 그날 도장을 이미 받았으면 보내지 않습니다. */

const ALARM_SHEET = 'Alarms';
const ALARM_HEADERS = ['user_sub', 'on', 'time', 'devices_json', 'last_day', 'updated_at'];
const ALARM_DEFAULT = '07:00';
const ALARM_MAX_DEVICES = 6;
const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|[\w.-]+\.push\.services\.mozilla\.com|updates\.push\.services\.mozilla\.com|[\w.-]*\.?push\.apple\.com|[\w.-]+\.notify\.windows\.com)\//;

function alarmSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(ALARM_SHEET);
  if (!sh) {
    sh = ss.insertSheet(ALARM_SHEET);
    sh.getRange(1, 1, 1, ALARM_HEADERS.length).setValues([ALARM_HEADERS]);
    sh.getRange(1, 1, sh.getMaxRows(), ALARM_HEADERS.length).setNumberFormat('@');
  }
  return sh;
}
function alarmRows(sh) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, ALARM_HEADERS.length).getDisplayValues().map(function (r, i) {
    return { row: i + 2, sub: r[0], on: r[1] === '1', time: /^\d{2}:\d{2}$/.test(r[2]) ? r[2] : ALARM_DEFAULT, devices: parseJsonArray(r[3]), last_day: r[4] };
  });
}
function alarmSave(sh, a) {
  const row = a.row || Math.max(2, sh.getLastRow() + 1);
  sh.getRange(row, 1, 1, ALARM_HEADERS.length).setNumberFormat('@').setValues([[a.sub, a.on ? '1' : '', a.time, JSON.stringify(a.devices), a.last_day || '', new Date().toISOString()]]);
  a.row = row;
}
function nowHm() {
  return Utilities.formatDate(new Date(), 'America/Toronto', 'HH:mm');
}

function handleAlarm(user, action, body) {
  const sh = alarmSheet();
  const a = alarmRows(sh).filter(function (x) { return x.sub === user.sub; })[0] || { row: 0, sub: user.sub, on: false, time: ALARM_DEFAULT, devices: [], last_day: '' };
  if (action === 'notes_alarm_set') {
    const time = String(body.time || a.time);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { ok: false, error: '시각을 다시 골라 주세요.' };
    a.on = body.on === true;
    a.time = time;
    a.last_day = time <= nowHm() ? todayString() : ''; // 오늘 그 시각이 이미 지났으면 내일부터
    alarmSave(sh, a);
    alarmPlan();
  } else if (action === 'notes_alarm_device') {
    const url = String(body.endpoint || '');
    if (url.length > 1000 || !PUSH_HOSTS.test(url)) return { ok: false, error: '이 브라우저의 알림 주소를 쓸 수 없습니다.' };
    a.devices = a.devices.filter(function (d) { return d !== url; }).concat([url]).slice(-ALARM_MAX_DEVICES);
    alarmSave(sh, a);
  } else if (action !== 'notes_alarm_get') return { ok: false, error: '알 수 없는 작업입니다.' };
  return { ok: true, alarm: { on: a.on, time: a.time, devices: a.devices.length, key: pushKeys().pub } };
}

/** 오늘 남은 알림 가운데 가장 이른 시각에 한 번 예약합니다 */
function alarmPlan() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'alarmTick') ScriptApp.deleteTrigger(t); });
  const today = todayString();
  const now = nowHm();
  const next = alarmRows(alarmSheet())
    .filter(function (a) { return a.on && a.devices.length && a.last_day !== today && a.time > now; })
    .map(function (a) { return a.time; })
    .sort()[0];
  if (next) ScriptApp.newTrigger('alarmTick').timeBased().at(torontoAt(today, Number(next.slice(0, 2)), Number(next.slice(3)))).create();
  return next || '';
}

/** 시각이 된 사람들에게 보냅니다 */
function alarmTick() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const today = todayString();
    const now = Utilities.formatDate(new Date(Date.now() + 60000), 'America/Toronto', 'HH:mm'); // 1분 일찍 깨어나도 함께 보냅니다
    const sh = alarmSheet();
    const due = today < yearOpenAt() ? [] : alarmRows(sh).filter(function (a) { return a.on && a.devices.length && a.last_day !== today && a.time <= now; });
    if (due.length) {
      const read = alarmReadToday(today);
      const auth = {};
      due.forEach(function (a) {
        if (!read[a.sub]) a.devices = a.devices.filter(function (url) { return pushSend(url, auth); });
        a.last_day = today;
        alarmSave(sh, a);
      });
    }
  } finally {
    lock.releaseLock();
  }
  alarmPlan();
}
function alarmReadToday(today) {
  const out = {};
  const sh = getGameSheet();
  const last = sh.getLastRow();
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, 4).getValues().forEach(function (r) {
    const days = parseJsonObject(r[3]).readDays || {};
    if (days[today]) out[String(r[0])] = true;
  });
  return out;
}

/** 한 기기에 보냅니다. false = 더는 쓸 수 없는 주소라 지웁니다 */
function pushSend(url, auth) {
  try {
    const aud = /^https:\/\/[^/]+/.exec(url)[0];
    if (!auth[aud]) auth[aud] = 'vapid t=' + pushToken(aud) + ', k=' + pushKeys().pub;
    const res = UrlFetchApp.fetch(url, { method: 'post', payload: '', headers: { Authorization: auth[aud], TTL: '10800', Urgency: 'normal' }, muteHttpExceptions: true });
    const code = res.getResponseCode();
    if (code >= 300) Logger.log('알림 응답 ' + code + ' ' + aud + ' ' + String(res.getContentText()).slice(0, 200));
    return code !== 404 && code !== 410;
  } catch (err) {
    Logger.log('알림 실패: ' + err);
    return true;
  }
}

/* 웹 푸시 서명 (VAPID, ES256). Apps Script 에는 이 서명이 없어서 P-256 계산을 직접 합니다. */
const EC = {
  p: BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff'),
  n: BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'),
  gx: BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'),
  gy: BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'),
};
const B0 = BigInt(0), B1 = BigInt(1), B2 = BigInt(2), B3 = BigInt(3), B4 = BigInt(4), B8 = BigInt(8);
function ecMod(a, m) { const r = a % m; return r < B0 ? r + m : r; }
function ecInv(a, m) {
  let r0 = m, r1 = ecMod(a, m), t0 = B0, t1 = B1;
  while (r1 > B0) { const q = r0 / r1; let x = r0 - q * r1; r0 = r1; r1 = x; x = t0 - q * t1; t0 = t1; t1 = x; }
  return ecMod(t0, m);
}
// 점은 야코비 좌표 [X, Y, Z] (Z = 0 이면 무한원점)
function ecDouble(P) {
  const p = EC.p;
  if (P[2] === B0) return P;
  const zz = ecMod(P[2] * P[2], p), yy = ecMod(P[1] * P[1], p), s = ecMod(B4 * P[0] * yy, p);
  const m = ecMod(B3 * (P[0] - zz) * (P[0] + zz), p);
  const x = ecMod(m * m - B2 * s, p);
  return [x, ecMod(m * (s - x) - B8 * yy * yy, p), ecMod(B2 * P[1] * P[2], p)];
}
function ecAdd(P, Q) {
  const p = EC.p;
  if (P[2] === B0) return Q;
  if (Q[2] === B0) return P;
  const z1 = ecMod(P[2] * P[2], p), z2 = ecMod(Q[2] * Q[2], p);
  const u1 = ecMod(P[0] * z2, p), u2 = ecMod(Q[0] * z1, p);
  const s1 = ecMod(P[1] * z2 * Q[2], p), s2 = ecMod(Q[1] * z1 * P[2], p);
  if (u1 === u2) return s1 === s2 ? ecDouble(P) : [B1, B1, B0];
  const h = ecMod(u2 - u1, p), r = ecMod(s2 - s1, p), hh = ecMod(h * h, p), hhh = ecMod(h * hh, p), v = ecMod(u1 * hh, p);
  const x = ecMod(r * r - hhh - B2 * v, p);
  return [x, ecMod(r * (v - x) - s1 * hhh, p), ecMod(P[2] * Q[2] * h, p)];
}
function ecMul(k) {
  let R = [B1, B1, B0];
  const bits = k.toString(2);
  for (let i = 0; i < bits.length; i++) {
    R = ecDouble(R);
    if (bits[i] === '1') R = ecAdd(R, [EC.gx, EC.gy, B1]);
  }
  const zi = ecInv(R[2], EC.p), zz = ecMod(zi * zi, EC.p);
  return [ecMod(R[0] * zz, EC.p), ecMod(R[1] * zz * zi, EC.p)];
}
function hex64(n) { return ('0'.repeat(64) + n.toString(16)).slice(-64); }
function hexBytes(hex) {
  const out = [];
  for (let i = 0; i < hex.length; i += 2) { const b = parseInt(hex.substr(i, 2), 16); out.push(b > 127 ? b - 256 : b); } // Apps Script 의 바이트는 -128 ~ 127
  return out;
}
function b64u(data) { return Utilities.base64EncodeWebSafe(data).replace(/=+$/, ''); }

function pushKeys() {
  const props = PropertiesService.getScriptProperties();
  let d = props.getProperty('PUSH_PRIVATE');
  let pub = props.getProperty('PUSH_PUBLIC');
  if (!d || !pub) {
    const n = ecMod(BigInt('0x' + sha256(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid())), EC.n - B1) + B1;
    d = hex64(n);
    const P = ecMul(n);
    pub = b64u(hexBytes('04' + hex64(P[0]) + hex64(P[1])));
    props.setProperties({ PUSH_PRIVATE: d, PUSH_PUBLIC: pub });
  }
  return { d: d, pub: pub };
}
function ecSign(text, dHex) {
  const d = BigInt('0x' + dHex);
  const zHex = sha256(text);
  const z = BigInt('0x' + zHex);
  for (let i = 0; ; i++) {
    // 서명마다 다른 비밀 수 k 를 비밀키와 내용에서 만들어, 같은 k 가 다른 내용에 다시 쓰이지 않게 합니다
    const mac = Utilities.computeHmacSha256Signature(zHex + ':' + i, dHex);
    const k = BigInt('0x' + mac.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join(''));
    if (k === B0 || k >= EC.n) continue;
    const r = ecMod(ecMul(k)[0], EC.n);
    const s = ecMod(ecInv(k, EC.n) * (z + r * d), EC.n);
    if (r !== B0 && s !== B0) return b64u(hexBytes(hex64(r) + hex64(s)));
  }
}
function pushToken(aud) {
  const body = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + b64u(JSON.stringify({ aud: aud, exp: Math.floor(Date.now() / 1000) + 43200, sub: 'https://hanyj123-cmd.github.io/SermonNotes/' }));
  return body + '.' + ecSign(body, pushKeys().d);
}

/* ---------- 정시 예약 ----------
   GitHub 의 예약 실행은 몇 시간씩 늦거나 빠지는 일이 잦아서, 정해진 시각에는 이 Apps Script 가 실행을 요청합니다.
     설명 · 퀴즈 만들기(오늘부터 여드레치 가운데 빠진 날) : 매일 06:00
     새벽설교 찾기                                       : 매일 07:15, 08:00, 10:30 (10:30 에는 교회 새벽설교가 없는 날 다른 채널에서도 찾습니다)
     성경일독 알림                                       : 사람마다 고른 시각 (alarmTick)
   처음 한 번만: 편집기 위쪽 함수 목록에서 setupAutoSync 를 고르고 [실행] → 권한 허용. 끄려면 stopAutoSync.
   매일 새벽 1시쯤 planAutoSync 가 그날의 정확한 시각에 예약을 걸어 둡니다. */
const AUTO_TZ = 'America/Toronto';
const AUTO_JOBS = [
  { fn: 'autoSyncDaily', hour: 6, minute: 0 },
  { fn: 'autoSyncDawn', hour: 7, minute: 15 },
  { fn: 'autoSyncDawn', hour: 8, minute: 0 },
  { fn: 'autoSyncDawn', hour: 10, minute: 30 },
];
const AUTO_HANDLERS = ['planAutoSync', 'autoSyncDaily', 'autoSyncDawn', 'autoSyncSunday', 'alarmTick'];

/** 토론토 날짜 ymd(yyyy-MM-dd)의 hh:mm 을 실제 시각(Date)으로 바꿉니다 (서머타임 반영) */
function torontoAt(ymd, hour, minute) {
  const hm = ('0' + hour).slice(-2) + ':' + ('0' + minute).slice(-2);
  const build = function (offset) { return new Date(ymd + 'T' + hm + ':00' + offset.slice(0, 3) + ':' + offset.slice(3)); };
  let d = build(Utilities.formatDate(new Date(ymd + 'T12:00:00Z'), AUTO_TZ, 'Z'));
  const fixed = Utilities.formatDate(d, AUTO_TZ, 'Z'); // 서머타임이 바뀌는 날 보정
  if (Utilities.formatDate(d, AUTO_TZ, 'HH:mm') !== hm) d = build(fixed);
  return d;
}

function deleteAutoTriggers(onlyOneOff) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    const fn = t.getHandlerFunction();
    if (AUTO_HANDLERS.indexOf(fn) < 0) return;
    if (onlyOneOff && fn === 'planAutoSync') return;
    ScriptApp.deleteTrigger(t);
  });
}

/** 처음 한 번 실행: 매일 새벽 계획 트리거를 만들고, 오늘 남은 시각도 바로 예약합니다 */
function setupAutoSync() {
  deleteAutoTriggers(false);
  ScriptApp.newTrigger('planAutoSync').timeBased().everyDays(1).atHour(1).inTimezone(AUTO_TZ).create();
  const planned = planAutoSync();
  Logger.log('자동 동기화를 켰습니다. 오늘 남은 예약: ' + (planned.join(', ') || '(없음 — 내일부터)'));
  return planned;
}

function stopAutoSync() {
  deleteAutoTriggers(false);
  Logger.log('자동 동기화를 껐습니다.');
}

/** 매일 새벽: 오늘 남은 시각들을 정확히 예약합니다 */
function planAutoSync() {
  deleteAutoTriggers(true);
  const now = new Date();
  const ymd = Utilities.formatDate(now, AUTO_TZ, 'yyyy-MM-dd');
  const planned = [];
  AUTO_JOBS.forEach(function (job) {
    const when = torontoAt(ymd, job.hour, job.minute);
    if (when.getTime() <= now.getTime() + 60000) return; // 이미 지난 시각은 건너뜀
    ScriptApp.newTrigger(job.fn).timeBased().at(when).create();
    planned.push(job.fn + ' ' + Utilities.formatDate(when, AUTO_TZ, 'HH:mm'));
  });
  const alarm = alarmPlan();
  if (alarm) planned.push('alarmTick ' + alarm);
  return planned;
}

/** GitHub 에 실행을 요청합니다. 실패하면 1분 뒤 한 번 더 */
function autoDispatch(categories) {
  if (tryDispatch(categories)) return;
  Utilities.sleep(60000);
  dispatchSync(categories);
}
function autoSyncDaily() { autoDispatch('daily'); }
function autoSyncDawn() { autoDispatch('dawn_video'); }
