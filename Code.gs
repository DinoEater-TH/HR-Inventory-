/* Office Inventory Dashboard - Google Apps Script
 * ใช้กับ Spreadsheet ID ที่ระบุไว้ด้านล่าง ไม่ต้องเขียนโค้ดเพิ่ม
 */
const SPREADSHEET_ID = '11voKZ1nFezcgt5Jz2SaBNs4-th7V7xrNKZ2fkz1Fsqo';
const CATEGORIES = ['กระดาษ','อุปกรณ์เขียนและลบ','แฟ้มและซอง','อุปกรณ์หนีบและเย็บ','กาวและเทป','อุปกรณ์ตัดและวัด','ตรายางและหมึก','ไอทีและอิเล็กทรอนิกส์','สมุดและเบ็ดเตล็ด','อุปกรณ์จัดเก็บเอกสาร','อื่นๆ'];
// สถานะครุภัณฑ์ที่อนุญาต (ต้องมีแค่ 4 ค่านี้เท่านั้น)
const ASSET_STATUSES = ['ว่าง','ยืม','ชำรุด','จำหน่าย'];
const PT_ALLOWED_EMAILS = ['satkae@kku.ac.th','smanoo@kku.ac.th','bnichapa@kku.ac.th','ratcin@kku.ac.th','wanwti@kku.ac.th','pumisa@kku.ac.th','nongas@kku.ac.th','emchob@kku.ac.th','waruku@kku.ac.th','pongka@kku.ac.th','orraph@kku.ac.th','auchya@kku.ac.th','nadapo@kku.ac.th','suppat@kku.ac.th','chaijan@kku.ac.th','kasadu@kku.ac.th','nongkan@kku.ac.th','woramas@kku.ac.th','patrup@kku.ac.th','rattko@kku.ac.th','nuskab@kku.ac.th','piyawth@kku.ac.th','lamtch@kku.ac.th','rattis@kku.ac.th','kaniou@kku.ac.th','thanana@kku.ac.th','kwansu@kku.ac.th','lyuwan@kku.ac.th','thitmu@kku.ac.th','thitset@kku.ac.th','nipaku@kku.ac.th','pannee@kku.ac.th','prewbu@kku.ac.th','kanipan@kku.ac.th','kpatsa@kku.ac.th','nuttta@kku.ac.th','kwarun@kku.ac.th','poonwe@kku.ac.th','csupha@kku.ac.th','piamha@kku.ac.th','tippch@kku.ac.th','natnch@kku.ac.th','aurach@kku.ac.th','narudo@kku.ac.th','sasitho@kku.ac.th'];
// อีเมลที่อนุญาตให้เข้าใช้งานหน้าแดชบอร์ด (index.html)
const DASHBOARD_ALLOWED_EMAILS = ['smanoo@kku.ac.th','ratcin@kku.ac.th','pongka@kku.ac.th'];
const TABLES = {
  Inventory: ['ItemID','Code','Name','Category','Unit','Quantity','MinStock','Price','Location','Type','Status','UpdatedAt','Notes'],
  Transactions: ['TxnID','Date','Type','ItemID','Code','Name','Quantity','Unit','Requester','Department','Note','CreatedAt','BatchID','ReceivedStatus','ReceivedAt','ReceivedBy','Email'],
  Assets: ['AssetID','AssetCode','Name','Category','Department','Location','Responsible','Status','PurchaseDate','Cost','Note','UpdatedAt'],
  AssetLoans: ['LoanID','AssetID','AssetCode','AssetName','Borrower','Department','Purpose','BorrowDate','DueDate','ConditionBefore','Status','ReturnDate','ReturnedComplete','ConditionAfter','Note','CreatedAt','UpdatedAt'],
  PrinterTopups: ['TopupID','Date','Time','Requester','Email','Amount','Remaining','Note','CreatedAt'],
  AccessLog: ['LogID','DateTime','Email','IP','Page','UserAgent']
};

/* ===== Apps Script = API รับ–ส่งข้อมูลเท่านั้น (JSON) =====
 * หน้าเว็บ (index.html / withdraw.html) จะเรียกผ่าน fetch ไปยัง URL นี้
 * รูปแบบ: GET  ?action=xxx&data={json}&callback=cb   (callback = JSONP สำรอง)
 *         POST { "action":"xxx", "data":{...} }        (Content-Type: text/plain)
 */
function doGet(e) {
  const p = (e && e.parameter) || {};
  return handle_({ action: p.action, data: p.data, callback: p.callback });
}
function doPost(e) {
  let body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { body = {}; }
  const p = (e && e.parameter) || {};
  return handle_({ action: body.action, data: body.data, callback: p.callback });
}
function handle_(req) {
  const cb = String(req.callback || '');
  let out;
  try {
    const action = String(req.action || '');
    if (!action) throw Error('ไม่ระบุ action');
    let data = req.data;
    if (typeof data === 'string') {
      const s = data.trim();
      if (!s) data = null;
      else if (s.charAt(0) === '{' || s.charAt(0) === '[') data = JSON.parse(s);
      // สตริงธรรมดา (เช่น รหัส ItemID) ปล่อยไว้เป็น string ตามเดิม
    }
    out = { ok: true, result: run_(action, data) };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  if (cb && /^[A-Za-z0-9_$]{1,64}$/.test(cb)) {
    return ContentService.createTextOutput('/**/' + cb + '(' + JSON.stringify(out) + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function run_(action, data) {
  switch (action) {
    case 'getDashboard': return getDashboard();
    case 'getTransactionHistory': return getTransactionHistory(data || {});
    case 'setWithdrawalStatus': return setWithdrawalStatus(data || {});
    case 'getWithdrawalStatus': return getWithdrawalStatus(data || {});
    case 'getItemList': return getItemList();
    case 'getNextItemCode': return getNextItemCode();
    case 'getNextAssetCode': return getNextAssetCode();
    case 'saveItem': return saveItem(data || {});
    case 'deleteItem': return deleteItem(idOf_(data));
    case 'saveAsset': return saveAsset(data || {});
    case 'deleteAsset': return deleteAsset(idOf_(data));
    case 'borrowAsset': return borrowAsset(data || {});
    case 'returnAsset': return returnAsset(data || {});
    case 'deleteAssetLoan': return deleteAssetLoan(idOf_(data));
    case 'deletePrinterTopup': return deletePrinterTopup(idOf_(data));
    case 'recordTransaction': return recordTransaction(data || {});
    case 'recordBatch': return recordBatch(data || {});
    case 'recordWithdrawalBatch': return recordWithdrawalBatch(data || {});
    case 'recordDashboardAccess': return recordDashboardAccess(data || {});
    case 'recordPrinterTopup': return recordPrinterTopup(data || {});
    case 'importItems': return importItems(data);
    case 'importItemsFromUrl': return importItemsFromUrl(data);
    case 'importItemsFromText': return importItemsFromText(data);
    case 'setup': return setup();
    default: throw Error('ไม่รู้จัก action: ' + action);
  }
}
function ss_() { return SpreadsheetApp.openById(SPREADSHEET_ID); }

/* ===== Google Chat notification =====
 * เก็บ webhook ไว้ใน chat-config.local.gs (file นี้ถูก .gitignore ไม่ถูก commit)
 * ถ้าไม่มีไฟล์นั้น ระบบจะไม่ส่งแจ้งเตือน แต่การเบิก/ตัดสต็อกยังทำงานปกติ
 */
function chatWebhookUrl_() {
  try {
    if (typeof CHAT_WEBHOOK_URL === 'string' && CHAT_WEBHOOK_URL.trim()) return CHAT_WEBHOOK_URL.trim();
  } catch (e) { /* ไม่มีไฟล์ config */ }
  return '';
}
function chatTime_(d) {
  try { return Utilities.formatDate(d || new Date(), 'Asia/Bangkok', 'dd MMM yyyy HH:mm'); }
  catch (e) { return String(d || ''); }
}
function notifyChatWithdrawal_(p) {
  const url = chatWebhookUrl_();
  if (!url) { Logger.log('Chat: ไม่พบ CHAT_WEBHOOK_URL — ข้ามการแจ้งเตือน'); return false; }
  p = p || {};
  const items = Array.isArray(p.items) ? p.items : [];
  const lines = [];
  lines.push('🚨 มีรายการเบิกพัสดุใหม่');
  lines.push('🔖 เลขที่: #' + String(p.batchId || '-').slice(-8));
  lines.push('🕒 เวลา: ' + chatTime_(p.now) + ' น.');
  lines.push('👤 ผู้เบิก: ' + (String(p.req || '').trim() || '-'));
  if (String(p.email || '').trim()) lines.push('📧 อีเมล: ' + String(p.email).trim());
  lines.push('🏢 หน่วยงาน: ' + (String(p.dept || '').trim() || '-'));
  lines.push('📦 รายการ (' + (p.count || items.length) + ' รายการ):');
  items.slice(0, 20).forEach(function (x) {
    lines.push('• ' + String(x.Code || '') + ' ' + String(x.Name || '') + ' — ' + num_(x.Quantity) + ' ' + String(x.Unit || '') +
      ' (เหลือ ' + num_(x.Remaining) + ')');
  });
  if (items.length > 20) lines.push('… และอีก ' + (items.length - 20) + ' รายการ');
  if (String(p.note || '').trim()) lines.push('📝 หมายเหตุ: ' + String(p.note).trim());
  if (String(p.source || '').trim()) lines.push('🔗 ช่องทาง: ' + String(p.source).trim());
  lines.push('เปิดแดชบอร์ด: https://dinoeater-th.github.io/HR-Inventory-/index.html');
  try {
    const res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json; charset=UTF-8',
      payload: JSON.stringify({ text: lines.join('\n') }),
      muteHttpExceptions: true
    });
    const code = res ? res.getResponseCode() : 0;
    if (code >= 200 && code < 300) return true;
    Logger.log('Chat: ส่งไม่สำเร็จ HTTP ' + code + ' ' + (res ? String(res.getContentText()).slice(0, 300) : ''));
  } catch (err) {
    Logger.log('Chat: ส่งไม่สำเร็จ ' + String((err && err.message) || err));
  }
  return false;
}

/* ===== Printer top-up notification ===== */
function printerWebhookUrl_() {
  try {
    if (typeof PRINTER_WEBHOOK_URL === 'string' && PRINTER_WEBHOOK_URL.trim()) return PRINTER_WEBHOOK_URL.trim();
  } catch (e) { /* ไม่มีไฟล์ config */ }
  return '';
}
function escChat_(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function chatLinkForEmail_(email) {
  return 'https://chat.google.com/dm/' + encodeURIComponent(String(email || '').trim());
}
function chatDateText_(s) {
  try {
    var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      return Utilities.formatDate(d, 'Asia/Bangkok', 'dd MMM yyyy');
    }
  } catch (e) {}
  return String(s || '-');
}
function notifyChatPrinterTopup_(p) {
  var url = printerWebhookUrl_();
  if (!url) { Logger.log('Chat: ไม่พบ PRINTER_WEBHOOK_URL — ข้ามการแจ้งเตือนเติมเงิน Printer'); return false; }
  p = p || {};
  var email = String(p.email || '').trim();
  var requester = String(p.requester || '').trim();
  var amountText = num_(p.amount).toLocaleString('en-US') + ' บาท';
  var remText = String(p.remaining === undefined || p.remaining === null ? '' : p.remaining).trim();
  var note = String(p.note || '').trim();
  var dateText = chatDateText_(p.date);
  var timeText = String(p.time || '').trim();
  var link = chatLinkForEmail_(email);
  var red = function (html) { return '<font color="#D93025">' + html + '</font>'; };

  var lines = [];
  lines.push('💰 จำนวนเงินที่เติม: ' + red('<b>' + escChat_(amountText) + '</b>'));
  lines.push('📧 อีเมล: ' + red('<b><a href="' + escChat_(link) + '">' + escChat_(email) + '</a></b>'));
  if (requester) lines.push('👤 ชื่อผู้ขอเติม: ' + red('<b>' + escChat_(requester) + '</b>'));
  if (remText !== '') lines.push('💳 เงินคงเหลือ: ' + escChat_(num_(remText).toLocaleString('en-US') + ' บาท'));
  if (note) lines.push('📝 หมายเหตุ: ' + escChat_(note));
  lines.push('📅 วันที่: ' + escChat_(dateText));
  lines.push('🕒 เวลา: ' + escChat_(timeText) + ' น.');
  lines.push('เปิดแดชบอร์ด: <a href="https://dinoeater-th.github.io/HR-Inventory-/index.html">HR Inventory</a>');

  var payload = {
    cardsV2: [{
      cardId: 'printerTopupCard',
      card: {
        header: { title: '🖨️ แจ้งเติมเงิน Printer' },
        sections: [{
          widgets: [
            { textParagraph: { text: lines.join('<br>') } }
          ]
        }]
      }
    }]
  };
  try {
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json; charset=UTF-8',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    var code = res ? res.getResponseCode() : 0;
    if (code >= 200 && code < 300) return true;
    Logger.log('Chat (Printer): ส่งการ์ดไม่สำเร็จ HTTP ' + code + ' ' + (res ? String(res.getContentText()).slice(0, 300) : ''));
    // สำรอง: ถ้า Cards v2 ถูกปฏิเสธ ให้ส่งเป็นข้อความธรรมดา
    var plain = ['🖨️ แจ้งเติมเงิน Printer', '💰 จำนวนเงินที่เติม: ' + amountText, '📧 อีเมล: ' + email + ' — ' + link];
    if (requester) plain.push('👤 ชื่อผู้ขอเติม: ' + requester);
    if (remText !== '') plain.push('💳 เงินคงเหลือ: ' + remText + ' บาท');
    if (note) plain.push('📝 หมายเหตุ: ' + note);
    plain.push('📅 วันที่: ' + dateText);
    plain.push('🕒 เวลา: ' + timeText + ' น.');
    var res2 = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json; charset=UTF-8',
      payload: JSON.stringify({ text: plain.join('\n') }),
      muteHttpExceptions: true
    });
    var code2 = res2 ? res2.getResponseCode() : 0;
    if (code2 >= 200 && code2 < 300) return true;
    Logger.log('Chat (Printer): fallback ส่งไม่สำเร็จ HTTP ' + code2);
  } catch (err) {
    Logger.log('Chat (Printer): ส่งไม่สำเร็จ ' + String((err && err.message) || err));
  }
  return false;
}


function recordDashboardAccess(p) {
  setup();
  p = p || {};
  const email = String(p.Email || '').trim().toLowerCase();
  if (!email) throw Error('กรุณากรอกอีเมล');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('รูปแบบอีเมลไม่ถูกต้อง');
  const allowed = DASHBOARD_ALLOWED_EMAILS.indexOf(email) >= 0;
  const ip = String(p.IP || '').trim().slice(0, 100);
  const page = String(p.Page || 'index.html').trim().slice(0, 100);
  const ua = String(p.UserAgent || '').trim().slice(0, 300);
  const now = new Date();
  const tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
  const dt = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm:ss');
  append_('AccessLog', {
    LogID: id_('AL'),
    DateTime: dt,
    Email: email,
    IP: ip || '-',
    Page: page,
    UserAgent: ua
  });
  if (!allowed) throw Error('อีเมลนี้ไม่มีสิทธิ์เข้าใช้งานหน้านี้');
  return { ok: true, allowed: true, email: email };
}
function recordPrinterTopup(p) {
  setup();
  p = p || {};
  const email = String(p.Email || '').trim();
  if (!email) throw Error('กรุณากรอกอีเมลผู้ขอเติม');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('รูปแบบอีเมลไม่ถูกต้อง');
  if (PT_ALLOWED_EMAILS.indexOf(email) < 0) throw Error('อีเมลนี้ไม่มีสิทธิ์แจ้งเติมเงิน Printer');
  const amount = num_(p.Amount);
  const allowed = [500, 1000, 1500, 2000];
  if (allowed.indexOf(amount) < 0) throw Error('กรุณาเลือกจำนวนเงินที่เติม (500 / 1,000 / 1,500 / 2,000 บาท)');
  const requester = String(p.Requester || '').trim();
  const rawRem = p.Remaining === undefined || p.Remaining === null ? '' : String(p.Remaining).trim();
  let remaining = '';
  if (rawRem !== '') {
    const rem = Number(rawRem);
    if (isNaN(rem) || rem < 0) throw Error('จำนวนเงินคงเหลือต้องเป็นตัวเลขไม่ติดลบ');
    remaining = rem;
  }
  const note = String(p.Note || '').trim();
  const now = new Date();
  const tz = 'Asia/Bangkok';
  let date = String(p.Date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  let time = String(p.Time || '').trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) time = Utilities.formatDate(now, tz, 'HH:mm');
  const rec = { TopupID: id_('PT'), Date: date, Time: time, Requester: requester, Email: email, Amount: amount, Remaining: remaining, Note: note, CreatedAt: now };
  append_('PrinterTopups', rec);
  const sent = notifyChatPrinterTopup_({ date: date, time: time, requester: requester, email: email, amount: amount, remaining: remaining, note: note });
  const dash = getDashboard();
  dash.chatSent = sent;
  dash.topupId = rec.TopupID;
  return dash;
}

// รับได้ทั้ง {id:'IT...'} และ 'IT...' (รองรับหน้าเว็บรุ่นเก่าที่ cache อยู่)
function idOf_(data) {
  if (data === null || data === undefined) return '';
  if (typeof data === 'object') return String(data.id || data.ID || data.ItemID || data.AssetID || data.LoanID || '');
  return String(data);
}
function padCode_(v) {
  const s=String(v===undefined||v===null?'':v).trim();
  if(!s) return '';
  const m=s.match(/^0*(\d+)$/);
  if(!m) return s;
  const n=parseInt(m[1],10);
  return n<1?'0001':(n<10?'000':n<100?'00':n<1000?'0':'')+n;
}
function nextCode_(rows, key) {
  let max=0;
  rows.forEach(r=>{const m=String(r[key]||'').trim().match(/^0*(\d+)$/);if(m){const n=parseInt(m[1],10);if(n>max)max=n;}});
  return padCode_(max+1);
}
function setup() {
  const book = ss_();
  // ตั้ง time zone ของสเปรดชีตเป็นกรุงเทพฯ เพื่อให้เวลาที่แสดงในชีตตรงกับเวลาจริง (กันชีตแสดงเป็น UTC)
  if (String(book.getSpreadsheetTimeZone()||'') !== 'Asia/Bangkok') book.setSpreadsheetTimeZone('Asia/Bangkok');
  Object.keys(TABLES).forEach(n => { let s=book.getSheetByName(n); if(!s) s=book.insertSheet(n); if(s.getLastRow()===0) s.appendRow(TABLES[n]); s.setFrozenRows(1); });
  Object.keys(TABLES).forEach(n => ensureHeaders_(n));
  if (!book.getSheetByName('Settings')) { const s=book.insertSheet('Settings'); s.appendRow(['Key','Value']); s.appendRow(['LowStockDefault','5']); }
  importExisting_();
  normalizeCodes_('Inventory','Code');
  normalizeAssetStatuses_();
  const assetSheet = sheet_('Assets');
  assetSheet.getRange(2, 2, Math.max(1, assetSheet.getMaxRows() - 1), 1).setNumberFormat('@');
  const ptSheet = sheet_('PrinterTopups');
  ptSheet.getRange(2, 2, Math.max(1, ptSheet.getMaxRows() - 1), 2).setNumberFormat('@');
  return 'พร้อมใช้งาน';
}
// เพิ่มคอลัมน์หัวตารางที่ยังไม่มี (รองรับชีตเดิมที่สร้างไว้ก่อนเพิ่มฟิลด์ใหม่)
function ensureHeaders_(name) {
  const s = sheet_(name);
  const want = TABLES[name];
  const lastCol = Math.max(1, s.getLastColumn());
  const have = s.getRange(1, 1, 1, lastCol).getValues()[0].map(function (x) { return String(x || '').trim(); });
  const missing = want.filter(function (h) { return have.indexOf(h) < 0; });
  if (!missing.length) return;
  const startCol = have.filter(function (x) { return x; }).length + 1;
  s.getRange(1, startCol, 1, missing.length).setValues([missing]);
  s.setFrozenRows(1);
}
// แปลงสถานะครุภัณฑ์เดิมให้เป็นชุดค่ามาตรฐาน 4 ค่า (ใช้งาน/ถูกยืม คือข้อมูลเก่า)
function assetStatus_(v) {
  const s = String(v || '').trim();
  if (s === 'ถูกยืม') return 'ยืม';
  if (s === 'ใช้งาน' || !s) return 'ว่าง';
  return ASSET_STATUSES.indexOf(s) >= 0 ? s : 'ว่าง';
}
// อัปเดตข้อมูลเดิมในชีตให้เป็นสถานะมาตรฐาน (เรียกตอน setup)
function normalizeAssetStatuses_() {
  const s = sheet_('Assets'), last = s.getLastRow();
  if (last < 2) return;
  const col = TABLES.Assets.indexOf('Status') + 1;
  if (col < 1) return;
  const rng = s.getRange(2, col, last - 1, 1), vals = rng.getValues();
  let changed = false;
  const next = vals.map(function (r) {
    const v = assetStatus_(r[0]);
    if (v !== String(r[0] || '').trim()) changed = true;
    return [v];
  });
  if (changed) rng.setValues(next);
}
function normalizeCodes_(table, key) {
  const s=sheet_(table), last=s.getLastRow();
  const col=TABLES[table].indexOf(key)+1;
  if(col<1) return;
  s.getRange(2,col,Math.max(1,s.getMaxRows()-1),1).setNumberFormat('@');
  if(last<2) return;
  const rng=s.getRange(2,col,last-1,1), vals=rng.getValues();
  let changed=false, max=0;
  vals.forEach(r=>{const m=String(r[0]||'').trim().match(/^0*(\d+)$/);if(m){const n=parseInt(m[1],10);if(n>max)max=n;}});
  const nextVals=vals.map(r=>{
    const cur=String(r[0]||'').trim();
    const padded=cur?padCode_(cur):padCode_(++max);
    if(padded!==r[0]) changed=true;
    return [padded];
  });
  if(changed) rng.setValues(nextVals);
}
function sheet_(n) { const s=ss_().getSheetByName(n); if(!s) throw Error('กรุณากด setup ก่อน'); return s; }
function rows_(n) { const v=sheet_(n).getDataRange().getValues(); if(v.length<2)return []; return v.slice(1).map(r=>v[0].reduce((o,h,i)=>(o[h]=r[i],o),{})); }
// คีย์ของรายการเบิก: ใช้ BatchID ถ้ามี ไม่งั้นใช้ เวลา+ประเภท+ผู้เบิก+หน่วยงาน+หมายเหตุ (ข้อมูลเก่า)
function txnKey_(r, iso) {
  const bid = String(r.BatchID || '').trim();
  if (bid) return bid;
  return [iso, r.Type, r.Requester, r.Department, r.Note].join('|');
}
function clean_(v) { return v instanceof Date ? v.toISOString() : (v==null?'':v); }
function json_(v) { return JSON.parse(JSON.stringify(v,(_,x)=>clean_(x))); }
function num_(v) { const n=Number(v); return isNaN(n)?0:n; }
function id_(p) { return p+Utilities.getUuid().replace(/-/g,'').slice(0,10).toUpperCase(); }
function append_(n,o) { sheet_(n).appendRow(TABLES[n].map(k=>o[k]===undefined?'':o[k])); }
function findRow_(n,key,value) { const s=sheet_(n), v=s.getDataRange().getValues(), c=v[0].indexOf(key); for(let i=1;i<v.length;i++)if(String(v[i][c])===String(value))return i+1; return -1; }
function update_(n,key,value,o) { const s=sheet_(n), v=s.getDataRange().getValues(), h=v[0], c=h.indexOf(key); for(let i=1;i<v.length;i++)if(String(v[i][c])===String(value)){Object.keys(o).forEach(k=>{const j=h.indexOf(k);if(j>=0)s.getRange(i+1,j+1).setValue(o[k]);});return;} throw Error('ไม่พบข้อมูล'); }

function getDashboard() {
  setup();
  const inventory=rows_('Inventory').map(x=>Object.assign({},x,{Code:padCode_(x.Code)})), tx=rows_('Transactions'), assets=rows_('Assets').map(x=>Object.assign({},x,{AssetCode:String(x.AssetCode||'').trim()})), assetLoans=rows_('AssetLoans').slice(-200).reverse();
  const low=inventory.filter(x=>num_(x.Quantity)<=num_(x.MinStock)&&String(x.Status||'ใช้งาน')!=='ยกเลิก');
  const totalQty=inventory.reduce((a,x)=>a+num_(x.Quantity),0), totalValue=inventory.reduce((a,x)=>a+num_(x.Quantity)*num_(x.Price),0);
  const cats={}; inventory.forEach(x=>cats[x.Category||'ไม่ระบุ']=(cats[x.Category||'ไม่ระบุ']||0)+num_(x.Quantity));
  // สถิติการเบิกสะสมทั้งหมด (ทุกครั้ง) ต่อรายการพัสดุ — ใช้จัดอันดับ "เบิกมาก/น้อยที่สุด"
  const wmap={};
  tx.forEach(function(t){
    if(String(t.Type||'').toUpperCase()!=='OUT')return;
    const k=String(t.ItemID||''); if(!k)return;
    if(!wmap[k])wmap[k]={ItemID:k,Code:padCode_(t.Code),Name:t.Name||'',Unit:t.Unit||'',Quantity:0};
    wmap[k].Quantity+=num_(t.Quantity);
  });
  const withdrawStats=Object.keys(wmap).map(function(k){return wmap[k]}).sort(function(a,b){return b.Quantity-a.Quantity});
  const printerTopups=rows_('PrinterTopups').slice(-200).reverse().map(function(x){
    const tz='Asia/Bangkok';
    let d=x.Date;
    if(d instanceof Date) d=Utilities.formatDate(d,tz,'yyyy-MM-dd');
    else { const m=String(d||'').match(/^(\d{4}-\d{2}-\d{2})/); d=m?m[1]:String(d||''); }
    let tm=x.Time;
    if(tm instanceof Date) tm=Utilities.formatDate(tm,tz,'HH:mm');
    else { const m=String(tm||'').match(/(\d{2}:\d{2})/); tm=m?m[1]:String(tm||''); }
    return Object.assign({},x,{Date:d,Time:tm});
  });
  return json_({inventory,assets,assetLoans,transactions:tx.slice(-100).reverse(),low,categories:cats,withdrawStats,printerTopups,nextItemCode:nextCode_(inventory,'Code'),summary:{items:inventory.length,quantity:totalQty,value:totalValue,assets:assets.length,low:low.length}});
}
// ประวัติการเบิก–รับเข้า: จัดกลุ่มเป็น "ครั้ง/ใบ" พร้อมรายการพัสดุในแต่ละครั้ง
function getTransactionHistory(p) {
  setup();
  p = p || {};
  const type = String(p.Type || '').toUpperCase();
  const query = String(p.Query || '').trim().toLowerCase();
  const days = Math.max(0, num_(p.Days));
  const limit = Math.min(500, Math.max(1, num_(p.Limit) || 50));
  const fromTs = p.From ? new Date(String(p.From) + 'T00:00:00+07:00').getTime() : 0;
  const toTs = p.To ? new Date(String(p.To) + 'T23:59:59+07:00').getTime() : 0;
  const cutoff = days ? Date.now() - days * 86400000 : 0;
  const receivedFilter = String(p.Received || '').trim();

  const groups = {};
  rows_('Transactions').forEach(function (r) {
    const d = r.Date instanceof Date ? r.Date : new Date(r.Date);
    const ts = d.getTime();
    if (!ts || isNaN(ts)) return;
    if (type && String(r.Type || '').toUpperCase() !== type) return;
    if (receivedFilter && String(r.Type || '').toUpperCase() !== 'OUT') return;
    const isReceived = String(r.ReceivedStatus || '').toUpperCase() === 'RECEIVED';
    if (receivedFilter === '0' && isReceived) return;
    if (receivedFilter === '1' && !isReceived) return;
    if (cutoff && ts < cutoff) return;
    if (fromTs && ts < fromTs) return;
    if (toTs && ts > toTs) return;
    if (query) {
      const hay = [r.Name, r.Code, r.Requester, r.Department, r.Note, r.TxnID, r.BatchID].join(' ').toLowerCase();
      if (hay.indexOf(query) < 0) return;
    }
    const iso = d.toISOString();
    // แถวที่บันทึกพร้อมกันจะได้ BatchID เดียวกัน (ข้อมูลเก่าที่ไม่มี BatchID ใช้เวลา+ผู้เบิก+หน่วยงานจัดกลุ่มแทน)
    const key = String(r.BatchID || '').trim() || [iso, r.Type, r.Requester, r.Department, r.Note].join('|');
    if (!groups[key]) {
      groups[key] = {
        Key: key,
        BatchID: String(r.BatchID || ''), Date: iso, Type: String(r.Type || '').toUpperCase(),
        Requester: String(r.Requester || ''), Department: String(r.Department || ''),
        Note: String(r.Note || ''), items: [], totalQty: 0,
        Received: false, ReceivedAt: '', ReceivedBy: ''
      };
    }
    const g = groups[key];
    g.items.push({ Code: padCode_(r.Code), Name: String(r.Name || ''), Quantity: num_(r.Quantity), Unit: String(r.Unit || '') });
    g.totalQty += num_(r.Quantity);
    if (isReceived) {
      g.Received = true;
      g.ReceivedBy = String(r.ReceivedBy || '');
      const rd = r.ReceivedAt ? (r.ReceivedAt instanceof Date ? r.ReceivedAt : new Date(r.ReceivedAt)) : null;
      if (rd && !isNaN(rd.getTime())) g.ReceivedAt = rd.toISOString();
    }
  });

  const all = Object.keys(groups).map(function (k) { return groups[k]; })
    .sort(function (a, b) { return a.Date < b.Date ? 1 : (a.Date > b.Date ? -1 : 0); });

  const stats = { events: all.length, out: 0, in: 0, outItems: 0, outQty: 0, pending: 0, received: 0 };
  all.forEach(function (g) {
    if (g.Type === 'OUT') {
      stats.out++; stats.outItems += g.items.length; stats.outQty += g.totalQty;
      if (g.Received) stats.received++; else stats.pending++;
    }
    else if (g.Type === 'IN') stats.in++;
  });

  return json_({ groups: all.slice(0, limit), total: all.length, stats: stats, hasMore: all.length > limit, limit: limit });
}
function getNextItemCode() { setup(); return nextCode_(rows_('Inventory'),'Code'); }
function saveItem(item) {
  setup(); const now=new Date();
  const code=padCode_(item.Code)||nextCode_(rows_('Inventory'),'Code');
  const o={ItemID:item.ItemID||id_('IT'),Code:code,Name:String(item.Name||'').trim(),Category:item.Category||'อื่นๆ',Unit:item.Unit||'ชิ้น',Quantity:num_(item.Quantity),MinStock:num_(item.MinStock),Price:num_(item.Price),Location:item.Location||'',Type:item.Type||'พัสดุ',Status:item.Status||'ใช้งาน',UpdatedAt:now,Notes:item.Notes||''};
  if(!o.Name)throw Error('กรุณาระบุชื่อรายการ');
  if(item.ItemID)update_('Inventory','ItemID',item.ItemID,o);else append_('Inventory',o); return getDashboard();
}
function recordTransaction(t) {
  setup(); const item=rows_('Inventory').find(x=>String(x.ItemID)===String(t.ItemID)); if(!item)throw Error('ไม่พบรายการพัสดุ');
  const q=num_(t.Quantity); if(q<=0)throw Error('จำนวนต้องมากกว่า 0'); const type=String(t.Type||'IN').toUpperCase(); let next=num_(item.Quantity);
  if(type==='OUT'){if(q>next)throw Error('จำนวนคงเหลือไม่พอ');next-=q;}else if(type==='IN')next+=q;else if(type==='ADJUST')next=q;else throw Error('ประเภทรายการไม่ถูกต้อง');
  update_('Inventory','ItemID',item.ItemID,{Quantity:next,UpdatedAt:new Date()});
  const batchId = id_('BX');
  append_('Transactions',{TxnID:id_('TX'),BatchID:batchId,Date:t.Date?new Date(t.Date):new Date(),Type:type,ItemID:item.ItemID,Code:padCode_(item.Code),Name:item.Name,Quantity:q,Unit:item.Unit,Requester:t.Requester||'',Department:t.Department||'',Note:t.Note||'',CreatedAt:new Date(),Email:t.Email||''});
  if (type === 'OUT') {
    notifyChatWithdrawal_({ batchId: batchId, now: new Date(), req: t.Requester, email: t.Email, dept: t.Department, note: t.Note,
      source: 'แดชบอร์ด · ปรับยอดรายการเดียว', count: 1,
      items: [{ Code: padCode_(item.Code), Name: item.Name, Quantity: q, Unit: item.Unit, Remaining: next }] });
  }
  return t.light ? { saved: true, name: item.Name, remaining: next, unit: item.Unit, data: getItemList() } : getDashboard();
}
// บันทึกรับเข้า/เบิกออกหลายรายการพร้อมกัน (แดชบอร์ด) — ตรวจครบทุกรายการก่อนเขียนข้อมูล
function recordBatch(p) {
  setup();
  const list = p && Array.isArray(p.items) ? p.items : [];
  const type = String(p.Type || 'IN').toUpperCase();
  if (type !== 'IN' && type !== 'OUT') throw Error('ประเภทรายการไม่ถูกต้อง (รับเข้า/เบิกออกเท่านั้น)');
  if (!list.length) throw Error('กรุณาเพิ่มรายการพัสดุอย่างน้อย 1 รายการ');
  const inv = rows_('Inventory');
  const normName = function (s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); };
  const byName = {};
  inv.forEach(function (x) { const k = normName(x.Name); if (k && !byName[k]) byName[k] = x; });

  const agg = {};      // ItemID -> จำนวน
  const newItems = []; // รายการใหม่ที่ยังไม่มีในคลัง
  list.forEach(function (li) {
    const q = num_(li && li.Quantity);
    if (q <= 0) throw Error('จำนวนต้องมากกว่า 0');
    const isNew = li && (li.New || li.NewName || (!li.ItemID && li.Name));
    if (isNew) {
      if (type !== 'IN') throw Error('การเบิกออกต้องเลือกรายการที่อยู่ในคลังเท่านั้น');
      const name = String(li.NewName || li.Name || '').trim().replace(/\s+/g, ' ');
      if (!name) throw Error('กรุณาระบุชื่อรายการใหม่');
      // ถ้ามีชื่อซ้ำกับของเดิมอยู่แล้ว ให้รวมเข้าของเดิม (กันข้อมูลซ้ำ)
      const exist = byName[normName(name)];
      if (exist) { const k = String(exist.ItemID); agg[k] = (agg[k] || 0) + q; return; }
      const found = newItems.filter(function (n) { return normName(n.name) === normName(name); })[0];
      if (found) { found.qty += q; return; }
      newItems.push({ name: name, unit: String(li.Unit || 'ชิ้น').trim() || 'ชิ้น', category: String(li.Category || 'อื่นๆ'), qty: q });
      return;
    }
    const key = String(li.ItemID || '');
    const item = inv.filter(function (x) { return String(x.ItemID) === key; })[0];
    if (!item) throw Error('ไม่พบรายการพัสดุในคลัง');
    agg[key] = (agg[key] || 0) + q;
  });

  const now = new Date();
  const batchId = id_('BX');
  const req = String(p.Requester || '').trim();
  const dept = p.Department || '';
  const note = p.Note || '';
  const result = [];

  // 1) รายการที่มีอยู่ในคลังแล้ว
  Object.keys(agg).forEach(function (k) {
    const item = inv.filter(function (x) { return String(x.ItemID) === k; })[0];
    const q = agg[k];
    const cur = num_(item.Quantity);
    if (type === 'OUT' && q > cur) throw Error(item.Name + ' คงเหลือไม่พอ (เหลือ ' + cur + ' ' + item.Unit + ')');
    const next = type === 'IN' ? cur + q : cur - q;
    update_('Inventory', 'ItemID', item.ItemID, { Quantity: next, UpdatedAt: now });
    append_('Transactions', { TxnID: id_('TX'), Date: now, Type: type, ItemID: item.ItemID, Code: padCode_(item.Code), Name: item.Name, Quantity: q, Unit: item.Unit, Requester: req, Department: dept, Note: note, CreatedAt: now, BatchID: batchId, Email: email });
    result.push({ Code: padCode_(item.Code), Name: item.Name, Quantity: q, Unit: item.Unit, Remaining: next, Created: false });
  });

  // 2) รายการใหม่ (รับเข้า) — สร้างรหัสพัสดุให้อัตโนมัติ
  if (newItems.length) {
    let maxCode = 0;
    rows_('Inventory').forEach(function (r) {
      const m = String(r.Code || '').trim().match(/^0*(\d+)$/);
      if (m) { const n = parseInt(m[1], 10); if (n > maxCode) maxCode = n; }
    });
    newItems.forEach(function (n) {
      maxCode += 1;
      const rec = { ItemID: id_('IT'), Code: padCode_(maxCode), Name: n.name, Category: n.category, Unit: n.unit, Quantity: n.qty, MinStock: 5, Price: 0, Location: '', Type: 'พัสดุ', Status: 'ใช้งาน', UpdatedAt: now, Notes: '' };
      append_('Inventory', rec);
      append_('Transactions', { TxnID: id_('TX'), Date: now, Type: 'IN', ItemID: rec.ItemID, Code: rec.Code, Name: rec.Name, Quantity: n.qty, Unit: rec.Unit, Requester: req, Department: dept, Note: note, CreatedAt: now, BatchID: batchId, Email: email });
      result.push({ Code: rec.Code, Name: rec.Name, Quantity: n.qty, Unit: rec.Unit, Remaining: n.qty, Created: true });
    });
  }

  if (type === 'OUT') {
    notifyChatWithdrawal_({ batchId: batchId, now: now, req: req, email: email, dept: dept, note: note,
      source: 'แดชบอร์ด · เบิกออกหลายรายการ', count: result.length, items: result });
  }
  return { saved: true, count: result.length, type: type, items: result, batchId: batchId, data: getDashboard() };
}
// บันทึกการเบิกหลายรายการพร้อมกัน (หน้าเบิกของ) — ตรวจสต็อกครบทุกรายการก่อนเขียนข้อมูล
function recordWithdrawalBatch(p) {
  setup();
  const list = p && Array.isArray(p.items) ? p.items : [];
  if (!list.length) throw Error('กรุณาเพิ่มรายการพัสดุอย่างน้อย 1 รายการ');
  const email = String(p.Email||'').trim();
  if (!email) throw Error('กรุณากรอกอีเมลผู้เบิก');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('รูปแบบอีเมลไม่ถูกต้อง');
  if (PT_ALLOWED_EMAILS.indexOf(email) < 0) throw Error('อีเมลนี้ไม่มีสิทธิ์เบิกพัสดุ');
  const inv = rows_('Inventory');
  // รวมจำนวนของรายการเดียวกันกัน (กันนับซ้ำ)
  const agg = {};
  list.forEach(li => { const k = String(li.ItemID); agg[k] = (agg[k] || 0) + num_(li.Quantity); });
  const plan = Object.keys(agg).map(k => {
    const item = inv.find(x => String(x.ItemID) === k);
    if (!item) throw Error('ไม่พบรายการพัสดุในคลัง');
    const q = agg[k];
    if (q <= 0) throw Error('จำนวนต้องมากกว่า 0');
    const cur = num_(item.Quantity);
    if (q > cur) throw Error(item.Name + ' คงเหลือไม่พอ (เหลือ ' + cur + ' ' + item.Unit + ')');
    return { item: item, q: q, next: cur - q };
  });
  const now = new Date();
  const batchId = id_('BX');
  const req = String(p.Requester || '').trim();
  const dept = p.Department || '';
  const note = p.Note || '';
  plan.forEach(function (row) {
    update_('Inventory', 'ItemID', row.item.ItemID, { Quantity: row.next, UpdatedAt: now });
    append_('Transactions', { TxnID: id_('TX'), Date: now, Type: 'OUT', ItemID: row.item.ItemID, Code: padCode_(row.item.Code), Name: row.item.Name, Quantity: row.q, Unit: row.item.Unit, Requester: req, Department: dept, Note: note, CreatedAt: now, BatchID: batchId, Email: email });
  });
  const receipt = plan.map(function (r) { return { Code: padCode_(r.item.Code), Name: r.item.Name, Quantity: r.q, Unit: r.item.Unit, Remaining: r.next }; });
  notifyChatWithdrawal_({ batchId: batchId, now: now, req: req, email: email, dept: dept, note: note,
    source: 'หน้าเบิกพัสดุ (withdraw.html)', count: receipt.length, items: receipt });
  return { saved: true, count: plan.length, batchId: batchId, receipt: receipt, data: getItemList() };
}
// ปรับสถานะการรับพัสดุของรายการเบิกทั้งชุด (ทุกแถวที่มี BatchID / คีย์เดียวกัน)
function setWithdrawalStatus(p) {
  setup();
  p = p || {};
  const key = String(p.Key || p.key || '').trim();
  if (!key) throw Error('ไม่พบรหัสรายการเบิก');
  const on = (function () {
    if (p.Received === true) return true;
    if (p.Received === false || p.Received === null || p.Received === undefined) return false;
    const rv = String(p.Received).trim().toUpperCase();
    return rv === '1' || rv === 'TRUE' || rv === 'RECEIVED' || rv === 'YES';
  })();
  const by = String(p.By || p.ReceivedBy || '').trim();
  const now = new Date();
  const sheet = sheet_('Transactions');
  const v = sheet.getDataRange().getValues();
  if (v.length < 2) throw Error('ไม่พบรายการเบิก');
  const h = v[0];
  const cStatus = h.indexOf('ReceivedStatus'), cAt = h.indexOf('ReceivedAt'), cBy = h.indexOf('ReceivedBy');
  if (cStatus < 0) throw Error('กรุณากด setup ก่อน');
  const updates = [];
  let batchId = '', isoOut = '';
  for (let i = 1; i < v.length; i++) {
    const r = h.reduce(function (o, hh, j) { o[hh] = v[i][j]; return o; }, {});
    const d = r.Date instanceof Date ? r.Date : new Date(r.Date);
    if (!d || isNaN(d.getTime())) continue;
    const iso = d.toISOString();
    if (txnKey_(r, iso) !== key) continue;
    if (String(r.Type || '').toUpperCase() !== 'OUT') continue;
    updates.push(i + 1);
    if (!batchId) batchId = String(r.BatchID || '');
    if (!isoOut) isoOut = iso;
  }
  if (!updates.length) throw Error('ไม่พบรายการเบิกที่ต้องการปรับสถานะ');
  updates.forEach(function (row) {
    sheet.getRange(row, cStatus + 1).setValue(on ? 'RECEIVED' : '');
    if (cAt >= 0) sheet.getRange(row, cAt + 1).setValue(on ? now : '');
    if (cBy >= 0) sheet.getRange(row, cBy + 1).setValue(on ? by : '');
  });
  return { saved: true, Key: key, BatchID: batchId, Date: isoOut, Received: on, ReceivedAt: on ? now.toISOString() : '', ReceivedBy: on ? by : '', count: updates.length };
}
// สถานะการรับพัสดุสำหรับผู้เบิก (เรียกซ้ำเป็นระยะเพื่ออัปเดตแบบใกล้เวลาจริง)
function getWithdrawalStatus(p) {
  setup();
  p = p || {};
  let keys = p.Keys || p.keys || p.BatchIDs || p.BatchID || [];
  if (typeof keys === 'string') keys = keys.split(',');
  if (!Array.isArray(keys)) keys = [];
  keys = keys.map(function (k) { return String(k || '').trim(); }).filter(Boolean).slice(0, 100);
  const want = {};
  keys.forEach(function (k) { want[k] = true; });
  const map = {};
  rows_('Transactions').forEach(function (r) {
    const d = r.Date instanceof Date ? r.Date : new Date(r.Date);
    if (!d || isNaN(d.getTime())) return;
    if (String(r.Type || '').toUpperCase() !== 'OUT') return;
    const iso = d.toISOString();
    const k = txnKey_(r, iso);
    if (keys.length && !want[k]) return;
    if (!map[k]) {
      map[k] = {
        Key: k, BatchID: String(r.BatchID || ''), Date: iso,
        Requester: String(r.Requester || ''), Department: String(r.Department || ''), Note: String(r.Note || ''),
        Received: false, ReceivedAt: '', ReceivedBy: '', items: 0, totalQty: 0
      };
    }
    const g = map[k];
    g.items++;
    g.totalQty += num_(r.Quantity);
    if (String(r.ReceivedStatus || '').toUpperCase() === 'RECEIVED') {
      g.Received = true;
      g.ReceivedBy = String(r.ReceivedBy || '');
      const rd = r.ReceivedAt ? (r.ReceivedAt instanceof Date ? r.ReceivedAt : new Date(r.ReceivedAt)) : null;
      if (rd && !isNaN(rd.getTime())) g.ReceivedAt = rd.toISOString();
    }
  });
  const batches = Object.keys(map).map(function (k) { return map[k]; })
    .sort(function (a, b) { return a.Date < b.Date ? 1 : (a.Date > b.Date ? -1 : 0); })
    .slice(0, 100);
  const pending = batches.filter(function (b) { return !b.Received; }).length;
  return { batches: batches, total: batches.length, pending: pending, received: batches.length - pending };
}
// ข้อมูลแบบเบาสำหรับหน้าเบิกของ (ไม่เปิดเผยข้อมูลจัดการคลัง)
function getItemList() {
  setup();
  const inventory = rows_('Inventory').map(x=>({ItemID:x.ItemID,Code:padCode_(x.Code),Name:x.Name,Quantity:num_(x.Quantity),Unit:x.Unit}));
  const transactions = rows_('Transactions').slice(-20).reverse();
  return json_({inventory, transactions});
}
function getNextAssetCode() { setup(); return nextCode_(rows_('Assets'),'AssetCode'); }
function saveAsset(a) {
  setup();
  const code=String(a.AssetCode||'').trim();
  if(!code)throw Error('กรุณาระบุหมายเลขรหัสครุภัณฑ์');
  const name=String(a.Name||'').trim();
  if(!name)throw Error('กรุณาระบุชื่อครุภัณฑ์');
  const dup=rows_('Assets').find(x=>String(x.AssetCode||'').trim()===code && String(x.AssetID)!==String(a.AssetID||''));
  if(dup)throw Error('รหัสครุภัณฑ์นี้มีอยู่ในระบบแล้ว: '+code);
  const rawStatus=String(a.Status||'').trim();
  if(rawStatus && rawStatus!=='ใช้งาน' && rawStatus!=='ถูกยืม' && ASSET_STATUSES.indexOf(rawStatus)<0)
    throw Error('สถานะครุภัณฑ์ต้องเป็นหนึ่งใน: '+ASSET_STATUSES.join(', '));
  const o={AssetID:a.AssetID||id_('AS'),AssetCode:code,Name:name,Category:a.Category||'ครุภัณฑ์สำนักงาน',Department:a.Department||'',Location:a.Location||'',Responsible:a.Responsible||'',Status:assetStatus_(rawStatus),PurchaseDate:a.PurchaseDate?new Date(a.PurchaseDate):'',Cost:num_(a.Cost),Note:a.Note||'',UpdatedAt:new Date()};
  if(a.AssetID)update_('Assets','AssetID',a.AssetID,o);else append_('Assets',o);
  return getDashboard();
}
function borrowAsset(p) {
  setup();
  const asset=rows_('Assets').find(x=>String(x.AssetID)===String(p.AssetID));
  if(!asset)throw Error('ไม่พบข้อมูลครุภัณฑ์');
  const curStatus=assetStatus_(asset.Status);
  if(curStatus==='ยืม')throw Error('ครุภัณฑ์ชิ้นนี้กำลังถูกยืมอยู่ กรุณาบันทึกคืนก่อน');
  if(curStatus==='ชำรุด'||curStatus==='จำหน่าย')throw Error('ครุภัณฑ์สถานะ '+curStatus+' ไม่สามารถยืมได้');
  const borrower=String(p.Borrower||'').trim();
  if(!borrower)throw Error('กรุณาระบุชื่อผู้ยืม');
  const borrowDate=String(p.BorrowDate||'').trim();
  if(!borrowDate)throw Error('กรุณาระบุวันที่ยืม');
  const dueDate=String(p.DueDate||'').trim();
  if(!dueDate)throw Error('กรุณาระบุวันที่กำหนดคืน');
  const purpose=String(p.Purpose||'').trim();
  if(!purpose)throw Error('กรุณาระบุว่านำไปใช้ในงานอะไร');
  const condBefore=String(p.ConditionBefore||'ปกติ/พร้อมใช้งาน').trim();
  const now=new Date();
  const loan={
    LoanID:id_('LN'),
    AssetID:asset.AssetID,
    AssetCode:String(asset.AssetCode||'').trim(),
    AssetName:asset.Name,
    Borrower:borrower,
    Department:p.Department||'',
    Purpose:purpose,
    BorrowDate:borrowDate,
    DueDate:dueDate,
    ConditionBefore:condBefore,
    Status:'กำลังยืม',
    ReturnDate:'',
    ReturnedComplete:'',
    ConditionAfter:'',
    Note:p.Note||'',
    CreatedAt:now,
    UpdatedAt:now
  };
  append_('AssetLoans',loan);
  update_('Assets','AssetID',asset.AssetID,{Status:'ยืม',UpdatedAt:now});
  return getDashboard();
}
function returnAsset(p) {
  setup();
  const loan=rows_('AssetLoans').find(x=>String(x.LoanID)===String(p.LoanID));
  if(!loan)throw Error('ไม่พบรายการยืมครุภัณฑ์');
  const retDate=String(p.ReturnDate||'').trim();
  if(!retDate)throw Error('กรุณาระบุวันที่คืน');
  const complete=String(p.ReturnedComplete||'ครบถ้วน').trim();
  const condAfter=String(p.ConditionAfter||'ปกติ/พร้อมใช้งาน').trim();
  const now=new Date();
  update_('AssetLoans','LoanID',loan.LoanID,{
    Status:'คืนแล้ว',
    ReturnDate:retDate,
    ReturnedComplete:complete,
    ConditionAfter:condAfter,
    Note:p.Note!==undefined?p.Note:(loan.Note||''),
    UpdatedAt:now
  });
  const nextStatus = condAfter.indexOf('ชำรุด')>=0 ? 'ชำรุด' : 'ว่าง';
  try { update_('Assets','AssetID',loan.AssetID,{Status:nextStatus,UpdatedAt:now}); } catch(_){}
  return getDashboard();
}
function deletePrinterTopup(id) {
  setup();
  const r=findRow_('PrinterTopups','TopupID',id);
  if(r<0)throw Error('ไม่พบข้อมูลการเติมเงิน Printer');
  sheet_('PrinterTopups').deleteRow(r);
  return getDashboard();
}
function deleteAssetLoan(id) {
  setup();
  const loan=rows_('AssetLoans').find(x=>String(x.LoanID)===String(id));
  const r=findRow_('AssetLoans','LoanID',id);
  if(r<0)throw Error('ไม่พบข้อมูลการยืม');
  sheet_('AssetLoans').deleteRow(r);
  if(loan && String(loan.Status)==='กำลังยืม') {
    try { update_('Assets','AssetID',loan.AssetID,{Status:'ว่าง',UpdatedAt:new Date()}); } catch(_){}
  }
  return getDashboard();
}
function deleteItem(id) { const r=findRow_('Inventory','ItemID',id);if(r<0)throw Error('ไม่พบข้อมูล');sheet_('Inventory').deleteRow(r);return getDashboard(); }
function deleteAsset(id) {
  const active=rows_('AssetLoans').find(x=>String(x.AssetID)===String(id)&&String(x.Status)==='กำลังยืม');
  if(active)throw Error('ไม่สามารถลบครุภัณฑ์ที่กำลังถูกยืมได้ กรุณาบันทึกคืนก่อน');
  const r=findRow_('Assets','AssetID',id);if(r<0)throw Error('ไม่พบข้อมูล');sheet_('Assets').deleteRow(r);return getDashboard();
}
function importItems(data) {
  setup();
  if (!Array.isArray(data) || !data.length) throw Error('ไม่พบข้อมูลในไฟล์');
  const inv=rows_('Inventory'), existing=inv.map(x=>padCode_(x.Code)).filter(Boolean);
  let max=0; inv.forEach(r=>{const m=String(r.Code||'').trim().match(/^0*(\d+)$/);if(m){const n=parseInt(m[1],10);if(n>max)max=n;}});
  let added=0,skipped=0;
  data.forEach(r=>{const name=String(r.Name||r['ชื่อรายการ']||r['รายการ']||r['ชื่อพัสดุ']||'').trim();if(!name){skipped++;return;}let code=padCode_(r.Code||r['รหัส']||r['รหัสพัสดุ']||r['ลำดับ']||'');if(code&&existing.indexOf(code)>=0){skipped++;return;}if(!code){code=padCode_(++max);}else{const m=code.match(/^0*(\d+)$/);if(m&&parseInt(m[1],10)>max)max=parseInt(m[1],10);}append_('Inventory',{ItemID:id_('IT'),Code:code,Name:name,Category:r.Category||r['หมวดหมู่']||r['ประเภท']||'อื่นๆ',Unit:r.Unit||r['หน่วย']||'ชิ้น',Quantity:num_(r.Quantity||r['จำนวน']||r['คงเหลือ']),MinStock:num_(r.MinStock||r['ขั้นต่ำ']||5),Price:num_(r.Price||r['ราคา']||r['ราคาต่อหน่วย']),Location:r.Location||r['สถานที่']||r['จุดเก็บ']||'',Type:r.Type||'พัสดุ',Status:'ใช้งาน',UpdatedAt:new Date(),Notes:r.Notes||r['หมายเหตุ']||''});if(code)existing.push(code);added++;});
  return {added,skipped,data:getDashboard()};
}
function importItemsFromUrl(url) {
  url=String(url||'').trim();
  if(!url) throw Error('กรุณาระบุลิงก์ไฟล์');
  // รองรับ Google Sheets URL โดยแปลงเป็น CSV export อัตโนมัติ
  const m=url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if(m) {
    const g=url.match(/[#&?]gid=(\d+)/), book=SpreadsheetApp.openById(m[1]);
    const sh=g?book.getSheets().find(s=>String(s.getSheetId())===g[1]):book.getSheets()[0];
    if(!sh) throw Error('ไม่พบแท็บตาม gid ในลิงก์');
    const v=sh.getDataRange().getDisplayValues();
    if(v.length<2) throw Error('ไม่พบข้อมูลในแท็บนี้');
    const h=v[0].map(x=>String(x).trim());
    return importItems(v.slice(1).filter(r=>r.some(x=>String(x).trim())).map(r=>{const o={};h.forEach((k,i)=>o[k]=r[i]||'');return o;}));
  }
  const response=UrlFetchApp.fetch(url,{followRedirects:true,muteHttpExceptions:true});
  if(response.getResponseCode()>=400) throw Error('เปิดลิงก์ไม่ได้ กรุณาตรวจสอบสิทธิ์การเข้าถึง');
  const text=response.getContentText('UTF-8').replace(/^\uFEFF/,'');
  const data=parseCsv_(text);
  return importItems(data);
}
function importItemsFromText(text) { return importItems(parseCsv_(String(text||'').replace(/^\uFEFF/,''))); }
function parseCsv_(text) {
  const lines=[], row=[]; let cell='', quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c==='"'){if(quoted&&n==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&n==='\n')i++;row.push(cell);lines.push(row.splice(0));cell='';}else cell+=c;}
  if(cell!==''||row.length){row.push(cell);lines.push(row);}
  if(lines.length<2) throw Error('ไม่พบข้อมูลในลิงก์');
  const headers=lines.shift().map(x=>String(x).trim());
  return lines.filter(r=>r.some(x=>String(x).trim())).map(r=>{const o={};headers.forEach((h,i)=>o[h]=r[i]||'');return o;});
}

// นำข้อมูลจากแท็บเดิมเข้าคลังครั้งแรก หากพบหัวตารางภาษาไทย/อังกฤษที่รู้จัก
function importExisting_() { const target=sheet_('Inventory'); if(target.getLastRow()>1)return; const skip=['Inventory','Transactions','Assets','Settings','PrinterTopups']; const source=ss_().getSheets().find(s=>skip.indexOf(s.getName())<0&&s.getLastRow()>1); if(!source)return; const v=source.getDataRange().getValues(), h=v[0].map(x=>String(x).trim().toLowerCase()); const col=(names)=>{for(const n of names){const i=h.indexOf(n.toLowerCase());if(i>=0)return i;}return -1;}; const name=col(['name','รายการ','ชื่อรายการ','ชื่อพัสดุ']), qty=col(['quantity','จำนวน','คงเหลือ','ยอดคงเหลือ']); if(name<0||qty<0)return; const code=col(['code','รหัส','รหัสพัสดุ']),cat=col(['category','หมวดหมู่','ประเภท']),unit=col(['unit','หน่วย']),price=col(['price','ราคา','ราคาต่อหน่วย']),loc=col(['location','สถานที่','จุดเก็บ']); v.slice(1).forEach(r=>{if(!r[name])return;append_('Inventory',{ItemID:id_('IT'),Code:code<0?'':r[code],Name:r[name],Category:cat<0?'อื่นๆ':r[cat],Unit:unit<0?'ชิ้น':r[unit],Quantity:num_(r[qty]),MinStock:5,Price:price<0?0:num_(r[price]),Location:loc<0?'':r[loc],Type:'พัสดุ',Status:'ใช้งาน',UpdatedAt:new Date(),Notes:''});}); }
