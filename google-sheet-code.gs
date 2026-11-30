/**
 * ============================================================================
 * H-DESIGN QLKH — GOOGLE SHEETS BACKEND (Google Apps Script)
 * ============================================================================
 * HƯỚNG DẪN CÀI ĐẶT (chỉ làm 1 lần, mất 2 phút):
 * 1. Tạo 1 file Google Sheet mới trên Google Drive của bạn.
 * 2. Trên thanh menu chọn: Tiện ích mở rộng (Extensions) -> Apps Script.
 * 3. Xóa hết code mặc định trong file Code.gs, dán toàn bộ nội dung file này vào.
 * 4. (Tùy chọn) Đổi SECRET_TOKEN bên dưới nếu muốn bảo mật thêm.
 * 5. Nhấn Lưu (Ctrl+S), sau đó bấm: Triển khai (Deploy) -> Tùy chọn triển khai mới (New deployment).
 * 6. Chọn loại: Ứng dụng web (Web app):
 *      - Thực thi dưới tư cách (Execute as): Tôi (Me)
 *      - Ai có quyền truy cập (Who has access): Bất kỳ ai (Anyone)
 * 7. Bấm Triển khai -> Cấp quyền -> Copy đường link Web App (https://script.google.com/macros/s/.../exec)
 * 8. Dán link đó vào biểu tượng Đám mây ở góc dưới bên trái phần mềm H-Design QLKH!
 * ============================================================================
 */

const SECRET_TOKEN = ''; // Để trống nếu không dùng mật khẩu, hoặc đặt VD: 'hdesign2026'

const SHEET_CUSTOMERS = 'KhachHang';
const SHEET_BRIEFS = 'PhieuYeuCau';
const SHEET_CONFIG = 'CauHinh';

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function checkAuth(token) {
  if (!SECRET_TOKEN) return true;
  return String(token || '') === String(SECRET_TOKEN);
}

function getOrCreateSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (headers && headers.length) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setFontWeight('bold')
        .setBackground('#0f172a')
        .setFontColor('#ffffff');
      sheet.setFrozenRows(1);
    }
  }
  return sheet;
}

function initSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sCust = getOrCreateSheet(ss, SHEET_CUSTOMERS, [
    'ID', 'Mã KH', 'Công ty', 'Người liên hệ', 'SĐT', 'Email', 'Lĩnh vực', 'Địa chỉ', 'Ghi chú', 'Ngày tạo', 'DataJSON'
  ]);
  const sBrief = getOrCreateSheet(ss, SHEET_BRIEFS, [
    'ID', 'Mã YC', 'Rev', 'Ngày lập', 'Khách hàng', 'Dự án', 'Thiết bị', 'SL', 'ĐVT',
    'Công suất', 'Môi chất', 'Trạng thái', 'Ưu tiên', 'Hạn giao', 'Thư mục CAD', 'Cập nhật', 'DataJSON'
  ]);
  const sCfg = getOrCreateSheet(ss, SHEET_CONFIG, ['Key', 'ValueJSON', 'UpdatedAt']);
  return { ss, sCust, sBrief, sCfg };
}

function getSpecValueFromBrief(brief, key) {
  const specs = brief.specs || [];
  for (let i = 0; i < specs.length; i++) {
    if (specs[i].key === key) return specs[i].value || '';
  }
  return '';
}

function readAllData() {
  const { sCust, sBrief, sCfg } = initSheets();

  // Read Customers
  const customers = [];
  const custLastRow = sCust.getLastRow();
  if (custLastRow >= 2) {
    const custRows = sCust.getRange(2, 1, custLastRow - 1, 11).getValues();
    for (let i = 0; i < custRows.length; i++) {
      const rawJson = custRows[i][10];
      if (rawJson) {
        try { customers.push(JSON.parse(rawJson)); } catch (e) {}
      }
    }
  }

  // Read Briefs
  const briefs = [];
  const briefLastRow = sBrief.getLastRow();
  if (briefLastRow >= 2) {
    const briefRows = sBrief.getRange(2, 1, briefLastRow - 1, 17).getValues();
    for (let i = 0; i < briefRows.length; i++) {
      const rawJson = briefRows[i][16];
      if (rawJson) {
        try { briefs.push(JSON.parse(rawJson)); } catch (e) {}
      }
    }
  }

  // Read Config
  let companyProfile = null;
  let optionalSpecs = null;
  const cfgLastRow = sCfg.getLastRow();
  if (cfgLastRow >= 2) {
    const cfgRows = sCfg.getRange(2, 1, cfgLastRow - 1, 2).getValues();
    for (let i = 0; i < cfgRows.length; i++) {
      const k = cfgRows[i][0];
      const v = cfgRows[i][1];
      if (k === 'companyProfile' && v) {
        try { companyProfile = JSON.parse(v); } catch (e) {}
      }
      if (k === 'optionalSpecs' && v) {
        try { optionalSpecs = JSON.parse(v); } catch (e) {}
      }
    }
  }

  return {
    customers,
    briefs,
    companyProfile,
    optionalSpecs,
    serverTime: new Date().toISOString(),
  };
}

function writeAllData(payload) {
  const { sCust, sBrief, sCfg } = initSheets();
  const customers = Array.isArray(payload.customers) ? payload.customers : [];
  const briefs = Array.isArray(payload.briefs) ? payload.briefs : [];

  const custMap = {};
  for (let i = 0; i < customers.length; i++) {
    custMap[customers[i].id] = customers[i].company || customers[i].name || '';
  }

  // Rewrite Customers
  if (sCust.getLastRow() >= 2) {
    sCust.getRange(2, 1, sCust.getLastRow() - 1, 11).clearContent();
  }
  if (customers.length > 0) {
    const rows = customers.map((c) => [
      c.id || '',
      c.code || '',
      c.company || '',
      c.name || '',
      c.phone || '',
      c.email || '',
      c.industry || '',
      c.address || '',
      c.notes || '',
      c.createdAt || '',
      JSON.stringify(c),
    ]);
    sCust.getRange(2, 1, rows.length, 11).setValues(rows);
  }

  // Rewrite Briefs
  if (sBrief.getLastRow() >= 2) {
    sBrief.getRange(2, 1, sBrief.getLastRow() - 1, 17).clearContent();
  }
  if (briefs.length > 0) {
    const rows = briefs.map((b) => [
      b.id || '',
      b.code || '',
      b.revision || 'Rev. 01',
      b.receivedDate || '',
      custMap[b.customerId] || '',
      b.projectName || '',
      b.title || '',
      b.quantity || '',
      b.unit || '',
      getSpecValueFromBrief(b, 'capacity'),
      getSpecValueFromBrief(b, 'refrigerant'),
      b.status || '',
      b.priority || '',
      b.deadline || '',
      b.cadFolder || '',
      b.updatedAt || '',
      JSON.stringify(b),
    ]);
    sBrief.getRange(2, 1, rows.length, 17).setValues(rows);
  }

  // Rewrite Config
  if (sCfg.getLastRow() >= 2) {
    sCfg.getRange(2, 1, sCfg.getLastRow() - 1, 3).clearContent();
  }
  const nowIso = new Date().toISOString();
  const cfgRows = [];
  if (payload.companyProfile) {
    cfgRows.push(['companyProfile', JSON.stringify(payload.companyProfile), nowIso]);
  }
  if (payload.optionalSpecs) {
    cfgRows.push(['optionalSpecs', JSON.stringify(payload.optionalSpecs), nowIso]);
  }
  if (cfgRows.length > 0) {
    sCfg.getRange(2, 1, cfgRows.length, 3).setValues(cfgRows);
  }

  return {
    savedCustomers: customers.length,
    savedBriefs: briefs.length,
    serverTime: nowIso,
  };
}

function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    if (!checkAuth(params.token)) {
      return jsonResponse({ ok: false, error: 'Sai mã bảo mật (token).' });
    }
    const action = params.action || 'pull';
    if (action === 'ping') {
      initSheets();
      return jsonResponse({ ok: true, message: 'Kết nối Google Sheet thành công!', serverTime: new Date().toISOString() });
    }
    const data = readAllData();
    return jsonResponse({ ok: true, data });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    if (!checkAuth(body.token)) {
      return jsonResponse({ ok: false, error: 'Sai mã bảo mật (token).' });
    }
    const action = body.action || 'push';
    if (action === 'push') {
      const result = writeAllData(body.payload || {});
      return jsonResponse({ ok: true, result });
    }
    if (action === 'pull') {
      const data = readAllData();
      return jsonResponse({ ok: true, data });
    }
    return jsonResponse({ ok: false, error: 'Action không hợp lệ.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
