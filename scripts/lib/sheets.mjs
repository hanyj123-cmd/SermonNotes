// Google Sheets 읽고 쓰기 (서비스 계정)
import { google } from 'googleapis';

export function createSheetsClient(serviceAccountJson) {
  let creds;
  try {
    creds = JSON.parse(serviceAccountJson);
  } catch {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON 값이 올바른 JSON이 아닙니다.');
  }
  const auth = new google.auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return google.sheets({ version: 'v4', auth });
}

function colLetter(n) {
  // 1 -> A
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** 탭이 없으면 만들고, 헤더가 없으면 헤더를 씁니다. */
export async function ensureTab(sheets, spreadsheetId, title, headers) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const exists = meta.data.sheets?.some((s) => s.properties?.title === title);
  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: [{ addSheet: { properties: { title } } }] },
    });
  }
  const range = `${title}!A1:${colLetter(headers.length)}1`;
  const got = await sheets.spreadsheets.values.get({ spreadsheetId, range });
  const first = got.data.values?.[0] || [];
  if (first.length === 0) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range,
      valueInputOption: 'RAW',
      requestBody: { values: [headers] },
    });
  } else if (first.length < headers.length) {
    // 앞쪽 열 이름이 같을 때만, 새로 생긴 열의 이름을 뒤에 덧붙입니다 (기존 데이터는 그대로)
    const same = first.every((h, i) => h === headers[i]);
    if (same) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `${title}!${colLetter(first.length + 1)}1:${colLetter(headers.length)}1`,
        valueInputOption: 'RAW',
        requestBody: { values: [headers.slice(first.length)] },
      });
    }
  }
}

export const SETTINGS_TAB = 'Settings';
export const SETTINGS_HEADERS = ['key', 'value'];

/** Settings 탭(앱의 관리 화면에서 저장한 값)을 { key: value } 로 읽습니다. 탭이 없으면 빈 객체. */
export async function readSettings(sheets, spreadsheetId) {
  try {
    const res = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${SETTINGS_TAB}!A2:B` });
    const out = {};
    for (const r of res.data.values || []) {
      const k = String(r[0] || '').trim();
      if (k) out[k] = String(r[1] ?? '');
    }
    return out;
  } catch {
    return {};
  }
}

/* ---------- Daily 탭: 날짜마다 한 줄. 게임 서버가 채점할 quiz_json 과 그날 설교 dawn_json 을 여기에 둡니다 ---------- */
export const DAILY_TAB = 'Daily';
export const DAILY_HEADERS = ['date', 'refs', 'status', 'passages_json', 'qt_json', 'study_json', 'group_json', 'quiz_json', 'videos_json', 'updated_at', 'note', 'commentary_json', 'dawn_json'];

export async function readDaily(sheets, spreadsheetId) {
  const res = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${DAILY_TAB}!A2:${colLetter(DAILY_HEADERS.length)}` });
  return (res.data.values || [])
    .map((r, i) => {
      const obj = { rowNumber: i + 2 };
      DAILY_HEADERS.forEach((h, c) => {
        obj[h] = r[c] ?? '';
      });
      return obj;
    })
    .filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.date));
}

/** 하루치를 저장합니다 (rowNumber 가 있으면 그 줄을 덮어쓰고, 없으면 새 줄). 저장한 줄 번호를 돌려줍니다 */
export async function writeDailyRow(sheets, spreadsheetId, rowNumber, obj) {
  const values = [DAILY_HEADERS.map((h) => obj[h] ?? '')];
  if (rowNumber) {
    await sheets.spreadsheets.values.update({ spreadsheetId, range: `${DAILY_TAB}!A${rowNumber}:${colLetter(DAILY_HEADERS.length)}${rowNumber}`, valueInputOption: 'RAW', requestBody: { values } });
    return rowNumber;
  }
  const res = await sheets.spreadsheets.values.append({ spreadsheetId, range: `${DAILY_TAB}!A1`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS', requestBody: { values } });
  const m = /![A-Z]+(\d+)/.exec(res?.data?.updates?.updatedRange || '');
  return m ? Number(m[1]) : 0;
}

/* ---------- 탭 하나를 머리글 이름으로 읽고 쓰기 ---------- */
export async function readTabRows(sheets, spreadsheetId, tab, headers) {
  const res = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${tab}!A2:${colLetter(headers.length)}` });
  return (res.data.values || []).map((r, i) => {
    const obj = { rowNumber: i + 2 };
    headers.forEach((h, c) => {
      obj[h] = r[c] ?? '';
    });
    return obj;
  });
}
export async function writeTabRow(sheets, spreadsheetId, tab, headers, rowNumber, obj) {
  const values = [headers.map((h) => obj[h] ?? '')];
  if (rowNumber) {
    await sheets.spreadsheets.values.update({ spreadsheetId, range: `${tab}!A${rowNumber}:${colLetter(headers.length)}${rowNumber}`, valueInputOption: 'RAW', requestBody: { values } });
    return rowNumber;
  }
  const res = await sheets.spreadsheets.values.append({ spreadsheetId, range: `${tab}!A1`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS', requestBody: { values } });
  const m = /![A-Z]+(\d+)/.exec(res?.data?.updates?.updatedRange || '');
  return m ? Number(m[1]) : 0;
}

/* ---------- Year 탭: 하루치 설명 · 퀴즈 · 질문 (Code.gs 의 YEAR_HEADERS 와 같은 순서) ---------- */
export const YEAR_TAB = 'Year';
export const YEAR_HEADERS = ['date', 'guide_json', 'by', 'updated_at', 'note'];
