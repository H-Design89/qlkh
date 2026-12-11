/**
 * H-Design QLKH — Main Application Logic
 * Professional Customer Specification Confirmation Sheet + Strict Completeness Validation
 */
(() => {
  const STATUS_MAP = {
    tiep_nhan: 'Tiếp nhận',
    dang_thiet_ke: 'Đang thiết kế',
    cho_duyet: 'Chờ khách xác nhận',
    chinh_sua: 'Chỉnh sửa',
    hoan_thanh: 'Hoàn thành',
    tam_dung: 'Tạm dừng',
  };

  const STATUS_SORT_ORDER = {
    tiep_nhan: 1,
    dang_thiet_ke: 2,
    cho_duyet: 3,
    chinh_sua: 4,
    tam_dung: 5,
    hoan_thanh: 6,
  };

  const PRIORITY_MAP = {
    khan_cap: 'Khẩn cấp',
    cao: 'Cao',
    trung_binh: 'Trung bình',
    thap: 'Thấp',
  };

  const DESIGN_TYPE_MAP = {
    da_co: {
      label: 'Thiết kế đã có',
      short: 'Đã có',
      capBg: '#BBF7D0',
      capText: '#14532D',
      borderColor: '#16A34A',
    },
    thiet_ke: {
      label: 'Thiết kế mới',
      short: 'Thiết kế',
      capBg: '#FEF08A',
      capText: '#0F172A',
      borderColor: '#EAB308',
    },
    dac_biet: {
      label: 'Thiết kế đặc biệt',
      short: 'Đặc biệt',
      capBg: '#FECACA',
      capText: '#7F1D1D',
      borderColor: '#DC2626',
    },
  };

  function isCapacitySpecRow(s) {
    if (!s) return false;
    if (s.key === 'capacity' || s.isPrimaryQtyRow) return true;
    return String(s.label || '').toLowerCase().includes('công suất');
  }

  function getRowCapColor(s, briefFallbackType = 'thiet_ke') {
    return (s && s.capColor) || briefFallbackType || 'thiet_ke';
  }

  function getBriefPrimaryCapRow(brief) {
    return (brief.specs || []).find((s) => isCapacitySpecRow(s)) || null;
  }

  function getDesignTypeInfo(type) {
    return DESIGN_TYPE_MAP[type] || DESIGN_TYPE_MAP.thiet_ke;
  }

  const CAD_EXTS = new Set(['dwg', 'dxf', 'step', 'stp', 'stl', 'igs', 'iges', 'sldprt', 'sldasm', 'ipt', 'iam']);

  const state = {
    companyProfile: { ...QLKHDB.DEFAULT_COMPANY_PROFILE },
    optionalSpecs: [...QLKHDB.DEFAULT_OPTIONAL_SPECS],
    cloudConfig: { url: '', token: '', lastSyncAt: '' },
    cloudStatus: 'offline',
    briefViewMode: localStorage.getItem('qlkh_brief_view') || 'cards',
    customers: [],
    briefs: [],
    attachmentCounts: {},
    currentView: 'dashboard',
    formSpecs: [],
    formCloneBaseline: null,
    formChecklist: [],
    formDriveLinks: [],
    activeDetailBriefId: null,
    activeLogFilter: 'all',
    activeLogDraftType: 'chat',
    activeLightboxUrl: null,
    activeLightboxFile: null,
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getTodayDateStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDaysToDateStr(dateStr, days = 1) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d + days);
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const parts = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (parts) return `${parts[3]}/${parts[2]}/${parts[1]}`;
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('vi-VN');
  }

  function formatDateTime(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    let val = bytes;
    while (val >= 1024 && i < units.length - 1) {
      val /= 1024;
      i++;
    }
    return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
  }

  function getFileExt(name = '') {
    const idx = name.lastIndexOf('.');
    return idx >= 0 ? name.slice(idx + 1).toLowerCase() : 'file';
  }

  function deadlineStatus(deadline, status) {
    if (!deadline || status === 'hoan_thanh' || status === 'tam_dung') return { cls: '', label: formatDate(deadline) };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dl = new Date(deadline + 'T00:00:00');
    const diffDays = Math.round((dl - today) / 86400000);
    if (diffDays < 0) return { cls: 'deadline-overdue', label: `Quá hạn ${Math.abs(diffDays)} ngày (${formatDate(deadline)})` };
    if (diffDays === 0) return { cls: 'deadline-soon', label: `Hôm nay (${formatDate(deadline)})` };
    if (diffDays <= 3) return { cls: 'deadline-soon', label: `Còn ${diffDays} ngày (${formatDate(deadline)})` };
    return { cls: '', label: formatDate(deadline) };
  }

  function toast(message, type = '') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    $('#toastContainer').appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) {
      el.classList.add('open');
      el.setAttribute('aria-hidden', 'false');
    }
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) {
      el.classList.remove('open');
      el.setAttribute('aria-hidden', 'true');
    }
  }

  function getCustomer(customerId) {
    return state.customers.find((x) => x.id === customerId) || null;
  }

  function getCustomerLabel(customerId) {
    const c = getCustomer(customerId);
    if (!c) return 'Khách hàng đã xóa';
    if (c.company && c.name && c.name !== c.company) return `${c.company} (${c.name})`;
    return c.company || c.name || c.code;
  }

  function getCustomerCompanyOnly(customerId) {
    const c = getCustomer(customerId);
    if (!c) return '—';
    return c.company || c.name || '—';
  }

  function getSpecVal(brief, key) {
    const specs = (brief.specs || []).filter((s) => !s.isGroupHeader);
    let found = specs.find((s) => s.key === key);
    if (!found) {
      const labelHints = {
        capacity: ['công suất', 'năng suất'],
        refrigerant: ['môi chất'],
        temp: ['te / t', 'nhiệt độ', 'te/t'],
        room_size: ['kích thước lọt lòng', 'kích thước phòng'],
      };
      const hints = labelHints[key] || [];
      found = specs.find((s) => {
        const lbl = (s.label || '').toLowerCase();
        return hints.some((h) => lbl.includes(h));
      });
    }
    return found ? (found.value || '').trim() : '';
  }

  function isRefrigerantSpecRow(r) {
    if (!r || r.isGroupHeader) return false;
    if (r.key === 'refrigerant') return true;
    const lbl = (r.label || '').toLowerCase();
    return (
      lbl.includes('môi chất') ||
      lbl.includes('gas lạnh') ||
      lbl.includes('refrigerant') ||
      lbl.includes('chất tải lạnh') ||
      lbl.includes('dung dịch')
    );
  }

  /**
   * Trích xuất danh sách hạng mục (Tên loại dàn, Công suất + màu + SL, Môi chất)
   * dùng chung cho cả Thẻ, Bảng và Tổng quan để luôn khớp 100% với nội dung phiếu.
   */
  function getBriefProductSummaries(b) {
    const specs = b.specs || [];
    const hasGroups = specs.some((s) => s.isGroupHeader);

    if (hasGroups) {
      const sections = [];
      let current = { name: (b.title || '').trim() || 'Hạng mục 1', groupQty: '', rows: [] };
      for (const s of specs) {
        if (s.isGroupHeader) {
          if (current.rows.length > 0) sections.push(current);
          current = {
            name: (s.label || '').trim() || 'Sản phẩm',
            groupQty: (s.qty || '').trim(),
            rows: [],
          };
        } else {
          current.rows.push(s);
        }
      }
      if (current.rows.length > 0 || sections.length === 0) sections.push(current);

      const singleSection = sections.length === 1;
      return {
        hasGroups: true,
        items: sections.map((sec) => {
          const capRows = sec.rows.filter((r) => isCapacitySpecRow(r) && (r.value || '').trim());
          const refRow = sec.rows.find((r) => isRefrigerantSpecRow(r) && (r.value || '').trim());
          const fallbackBriefQty = singleSection && capRows.length <= 1 ? (b.quantity || '').trim() : '';
          const firstQty =
            capRows.map((r) => (r.qty || '').trim()).find(Boolean) ||
            sec.groupQty ||
            sec.rows.map((r) => (r.qty || '').trim()).find(Boolean) ||
            fallbackBriefQty;
          return {
            name: sec.name,
            caps: capRows.map((r) => ({
              value: (r.value || '').trim(),
              qty:
                (r.qty || '').trim() ||
                sec.groupQty ||
                (capRows.length === 1 ? fallbackBriefQty : ''),
              capColor: getRowCapColor(r, b.designType),
            })),
            qty: firstQty,
            refrigerant: refRow ? (refRow.value || '').trim() : '',
          };
        }),
      };
    }

    const nonGroup = specs.filter((s) => !s.isGroupHeader);
    const capRows = nonGroup.filter((r) => isCapacitySpecRow(r) && (r.value || '').trim());
    const refRow = nonGroup.find((r) => isRefrigerantSpecRow(r) && (r.value || '').trim());
    const hasAnyRowQty = capRows.some((r) => (r.qty || '').trim());
    const firstQty =
      capRows.map((r) => (r.qty || '').trim()).find(Boolean) ||
      (b.quantity || '').trim();
    return {
      hasGroups: false,
      items: [
        {
          name: (b.title || '').trim(),
          caps: capRows.map((r) => ({
            value: (r.value || '').trim(),
            qty: (r.qty || '').trim() || (capRows.length === 1 || !hasAnyRowQty ? (b.quantity || '').trim() : ''),
            capColor: getRowCapColor(r, b.designType),
          })),
          qty: firstQty,
          refrigerant: refRow ? (refRow.value || '').trim() : '',
        },
      ],
    };
  }

  function buildBriefSummaryHtml(b) {
    const { hasGroups, items } = getBriefProductSummaries(b);

    if (hasGroups) {
      return `<div class="brief-group-summary">${items
        .map((item) => {
          const parts = [];
          item.caps.forEach((c) => {
            const dtInfo = getDesignTypeInfo(c.capColor);
            const qTxt = c.qty ? ` (SL: ${esc(c.qty)})` : '';
            parts.push(
              `<span style="background:${dtInfo.capBg};color:${dtInfo.capText};padding:1px 6px;border-radius:4px;font-weight:700">⚡ ${esc(c.value)}${qTxt}</span>`
            );
          });
          if (item.refrigerant) {
            parts.push(`<span>❄ <b>${esc(item.refrigerant)}</b></span>`);
          }
          return `<div class="brief-group-line"><strong>▸ ${esc(item.name)}</strong>${parts.length ? ': ' + parts.join(' • ') : ': <em style="color:var(--text-light)">Chưa nhập CS / môi chất</em>'}</div>`;
        })
        .join('')}</div>`;
    }

    const item = items[0];
    const chips = [];
    if (item.name) {
      chips.push(`<span class="spec-chip"><strong>${esc(item.name)}</strong></span>`);
    }
    item.caps.forEach((c) => {
      const dtInfo = getDesignTypeInfo(c.capColor);
      const qtyPart = c.qty ? ` • SL: ${esc(c.qty)}` : '';
      chips.push(
        `<span class="spec-chip" style="background:${dtInfo.capBg};color:${dtInfo.capText};font-weight:700;border-color:${dtInfo.borderColor}">⚡ ${esc(c.value)}${qtyPart}</span>`
      );
    });
    if (item.refrigerant) {
      chips.push(`<span class="spec-chip">❄ Môi chất: <strong>${esc(item.refrigerant)}</strong></span>`);
    }

    if (chips.length === 0) {
      return '<div class="spec-chips"><span class="spec-chip" style="color:var(--danger)">Chưa nhập thông số kỹ thuật</span></div>';
    }
    return `<div class="spec-chips">${chips.join('')}</div>`;
  }

  // ==================== STRICT COMPLETENESS VALIDATION ====================
  /**
   * Kiểm tra đầy đủ thông tin trước khi cho phép xuất phiếu xác nhận gửi khách hàng.
   * Trả về { isComplete, missing: string[], filledCount, totalRequired }
   */
  function validateBriefCompleteness(brief, customer) {
    const missing = [];
    let totalRequired = 0;
    let filledCount = 0;

    const check = (cond, msg) => {
      totalRequired++;
      if (cond) filledCount++;
      else missing.push(msg);
    };

    // 1. Thông tin khách hàng (chỉ bắt buộc Tên công ty)
    check(Boolean(customer && (customer.company || '').trim()), 'Khách hàng: Tên công ty');

    // 2. Thông tin chung của phiếu
    check(Boolean((brief.title || '').trim()), 'Tên thiết bị / Chủng loại');
    check(Boolean((brief.quantity || '').trim() && Number(String(brief.quantity).replace(',', '.')) > 0), 'Số lượng (phải > 0)');
    check(Boolean((brief.receivedDate || '').trim()), 'Ngày lập phiếu');
    check(Boolean((brief.deadline || '').trim()), 'Hạn bàn giao (Deadline)');
    check(Boolean((brief.preparedBy || '').trim()), 'Người lập phiếu / Kỹ sư phụ trách');

    // 3. Bảng thông số kỹ thuật — tất cả các dòng đều phải có tên và giá trị
    const specs = Array.isArray(brief.specs) ? brief.specs : [];
    if (specs.length === 0) {
      check(false, 'Bảng thông số kỹ thuật chưa có dòng nào');
    } else {
      specs.forEach((s, idx) => {
        const label = (s.label || '').trim();
        if (s.isGroupHeader) {
          check(Boolean(label), `Hàng tên sản phẩm (gộp cột) dòng ${idx + 1} chưa nhập tên`);
          return;
        }
        const val = (s.value || '').trim();
        check(Boolean(label && val), `Thông số "${label || 'Dòng ' + (idx + 1)}" chưa điền giá trị`);
      });
    }

    return {
      isComplete: missing.length === 0,
      missing,
      filledCount,
      totalRequired,
    };
  }

  // ==================== GOOGLE SHEETS CLOUD SYNC ====================
  let cloudPushTimer = null;

  function setCloudUiState(status) {
    state.cloudStatus = status;
    const btn = $('#btnCloudSync');
    const titleEl = $('#cloudStatusTitle');
    if (!btn || !titleEl) return;

    btn.classList.remove('cloud-offline', 'cloud-connected', 'cloud-syncing');
    btn.classList.add(`cloud-${status}`);

    if (status === 'connected') {
      titleEl.textContent = 'Synced';
    } else if (status === 'syncing') {
      titleEl.textContent = 'Syncing...';
    } else {
      titleEl.textContent = 'Not Synced';
    }
  }

  async function cloudPushData(silent = true) {
    const { url, token } = state.cloudConfig || {};
    if (!url) {
      setCloudUiState('offline');
      return false;
    }
    if (!navigator.onLine) {
      setCloudUiState('offline', 'Không có mạng', 'Đang lưu tạm trên máy');
      return false;
    }
    setCloudUiState('syncing', 'Đang đẩy lên Sheet...');
    try {
      const [customers, briefs, companyProfile, optionalSpecs] = await Promise.all([
        QLKHDB.getAllCustomers(),
        QLKHDB.getAllBriefs(),
        QLKHDB.getCompanyProfile(),
        QLKHDB.getOptionalSpecs(),
      ]);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'push',
          token: token || '',
          payload: { customers, briefs, companyProfile, optionalSpecs },
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'Lỗi từ Google Sheet');

      state.cloudConfig.lastSyncAt = json.result && json.result.serverTime ? json.result.serverTime : new Date().toISOString();
      await QLKHDB.saveCloudConfig(state.cloudConfig);
      setCloudUiState('connected');
      if (!silent) toast('Đã đồng bộ dữ liệu lên Google Sheet thành công!', 'success');
      return true;
    } catch (err) {
      console.warn('Cloud push failed:', err);
      setCloudUiState('offline', 'Không kết nối được Sheet', 'Nhấn để kiểm tra cấu hình');
      if (!silent) toast('Không kết nối được Google Sheet: ' + err.message, 'error');
      return false;
    }
  }

  async function cloudPullData(silent = true) {
    const { url, token } = state.cloudConfig || {};
    if (!url) {
      setCloudUiState('offline');
      return false;
    }
    if (!navigator.onLine) {
      setCloudUiState('offline', 'Không có mạng', 'Đang dùng dữ liệu trên máy');
      return false;
    }
    setCloudUiState('syncing', 'Đang tải từ Sheet...');
    try {
      const sep = url.includes('?') ? '&' : '?';
      const pullUrl = `${url}${sep}action=pull&token=${encodeURIComponent(token || '')}&_t=${Date.now()}`;
      const res = await fetch(pullUrl, { method: 'GET' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'Lỗi đọc Google Sheet');

      const remote = json.data || {};
      const hasRemoteData =
        (Array.isArray(remote.customers) && remote.customers.length > 0) ||
        (Array.isArray(remote.briefs) && remote.briefs.length > 0);

      if (hasRemoteData) {
        await QLKHDB.importAll({
          customers: remote.customers || [],
          briefs: remote.briefs || [],
          companyProfile: remote.companyProfile || state.companyProfile,
          attachments: [],
        });
        if (Array.isArray(remote.optionalSpecs) && remote.optionalSpecs.length) {
          await QLKHDB.saveOptionalSpecs(remote.optionalSpecs);
        }
        await reloadData();
        state.cloudConfig.lastSyncAt = remote.serverTime || new Date().toISOString();
        await QLKHDB.saveCloudConfig(state.cloudConfig);
        setCloudUiState('connected');
        if (!silent) toast(`Đã tải ${remote.briefs.length} phiếu từ Google Sheet!`, 'success');
      } else {
        // Sheet mới hoàn toàn trống -> tự động đẩy dữ liệu hiện có lên Sheet
        const pushed = await cloudPushData(true);
        if (pushed && !silent) toast('Sheet đang trống — đã tự động đẩy dữ liệu hiện có lên Sheet!', 'success');
      }
      return true;
    } catch (err) {
      console.warn('Cloud pull failed:', err);
      setCloudUiState('offline', 'Không kết nối được Sheet', 'Nhấn để kiểm tra cấu hình');
      if (!silent) toast('Không thể tải từ Google Sheet: ' + err.message, 'error');
      return false;
    }
  }

  function scheduleCloudPush() {
    if (!state.cloudConfig || !state.cloudConfig.url) return;
    clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(() => {
      cloudPushData(true);
    }, 600);
  }

  function openCloudSyncModal() {
    $('#cloudWebAppUrl').value = state.cloudConfig.url || '';
    $('#cloudToken').value = state.cloudConfig.token || '';
    const banner = $('#cloudModalStatusBanner');
    if (state.cloudStatus === 'connected') {
      banner.style.display = 'block';
      banner.className = 'validation-banner ok-banner';
      banner.innerHTML = `<strong>☁ Đã kết nối &amp; đồng bộ với Google Sheet</strong> (${state.cloudConfig.lastSyncAt ? formatDateTime(state.cloudConfig.lastSyncAt) : 'vừa xong'})`;
    } else if (state.cloudConfig.url) {
      banner.style.display = 'block';
      banner.className = 'validation-banner';
      banner.innerHTML = `<strong>⚠ Chưa kết nối được Google Sheet.</strong> Hãy kiểm tra mạng internet, đường link Web App (<code>.../exec</code>) và quyền truy cập <em>Bất kỳ ai (Anyone)</em>.`;
    } else {
      banner.style.display = 'none';
    }
    openModal('modalCloudSync');
  }

  async function handleSaveCloudConfig(e) {
    e.preventDefault();
    const url = ($('#cloudWebAppUrl').value || '').trim();
    const token = ($('#cloudToken').value || '').trim();
    state.cloudConfig = { url, token, lastSyncAt: state.cloudConfig.lastSyncAt || '' };
    await QLKHDB.saveCloudConfig(state.cloudConfig);
    if (!url) {
      setCloudUiState('offline');
      closeModal('modalCloudSync');
      toast('Đã ngắt kết nối Google Sheet (chuyển về lưu trên máy)');
      return;
    }
    const ok = await cloudPullData(false);
    if (ok) closeModal('modalCloudSync');
  }

  // ==================== DATA LOADING ====================
  async function reloadData() {
    const [customers, briefs, allAttachments, companyProfile, optionalSpecs, cloudConfig] = await Promise.all([
      QLKHDB.getAllCustomers(),
      QLKHDB.getAllBriefs(),
      QLKHDB.getAllAttachments(),
      QLKHDB.getCompanyProfile(),
      QLKHDB.getOptionalSpecs(),
      QLKHDB.getCloudConfig(),
    ]);

    state.companyProfile = companyProfile;
    state.optionalSpecs = optionalSpecs;
    state.cloudConfig = cloudConfig;
    state.customers = customers.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    briefs.forEach((b) => {
      if (Array.isArray(b.specs)) {
        b.specs.forEach((s) => {
          if (s && s.label === 'Fins (Cánh tản nhiệt)') s.label = 'Cánh tản nhiệt';
        });
      }
    });
    state.briefs = briefs.sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));

    const counts = {};
    let totalBytes = 0;
    for (const att of allAttachments) {
      counts[att.briefId] = (counts[att.briefId] || 0) + 1;
      totalBytes += att.size || 0;
    }
    state.attachmentCounts = counts;

    $('#badgeBriefCount').textContent = state.briefs.length;
    $('#badgeCustomerCount').textContent = state.customers.length;
    const totalLinks = state.briefs.reduce((sum, b) => sum + ((b.driveLinks || []).length), 0);
    $('#storageInfo').textContent = `${state.briefs.length} phiếu • ${totalLinks} link tài liệu Drive`;

    populateCustomerSelects();
    populateYearFilter();
    refreshSmartSuggestions();
    renderAllViews();
  }

  function populateYearFilter() {
    const years = new Set([String(new Date().getFullYear())]);
    state.briefs.forEach((b) => {
      const y = (b.receivedDate || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    });
    const sorted = Array.from(years).sort((a, b) => b.localeCompare(a));

    const sel = $('#briefFilterYear');
    if (sel) {
      const prev = sel.value;
      sel.innerHTML =
        '<option value="">Tất cả năm</option>' +
        sorted.map((y) => `<option value="${y}">Năm ${y}</option>`).join('');
      if (prev && years.has(prev)) sel.value = prev;
    }

    const expYear = $('#exportYearSelect');
    if (expYear) {
      const prevExp = expYear.value;
      expYear.innerHTML =
        '<option value="">Tất cả năm</option>' +
        sorted.map((y) => `<option value="${y}">Năm ${y}</option>`).join('');
      if (prevExp && years.has(prevExp)) expYear.value = prevExp;
      else expYear.value = '';
    }
  }

  // ==================== SMART INPUT MEMORY & AUTOCOMPLETE ====================
  function specSlug(label) {
    return (
      'dl_spec_' +
      String(label || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
    );
  }

  function appendUniqueOptionsToDatalist(id, values) {
    const dl = document.getElementById(id);
    if (!dl) return;
    const existing = new Set(Array.from(dl.querySelectorAll('option')).map((o) => o.value));
    for (const v of values) {
      const clean = (v || '').trim();
      if (clean && !existing.has(clean)) {
        existing.add(clean);
        const opt = document.createElement('option');
        opt.value = clean;
        dl.appendChild(opt);
      }
    }
  }

  function refreshSmartSuggestions() {
    const uniq = (arr) => {
      const seen = new Set();
      const out = [];
      for (const item of arr) {
        const clean = (item || '').trim();
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          out.push(clean);
        }
      }
      return out;
    };

    // 1. Merge learned values into built-in datalists
    appendUniqueOptionsToDatalist('listEquipTypes', state.briefs.map((b) => b.title));
    appendUniqueOptionsToDatalist('listUnits', state.briefs.map((b) => b.unit));

    const keyToBuiltIn = {
      refrigerant: 'listRefrigerants',
      tube: 'listTubes',
      fins: 'listFins',
      operation: 'listOperation',
      defrost: 'listDefrost',
      fan: 'listFans',
    };

    // 2. Build dynamic datalists for all other fields + every spec label
    const dynamicMap = {
      dl_cust_industry: uniq(state.customers.map((c) => c.industry)),
      dl_cust_address: uniq(state.customers.map((c) => c.address)),
      dl_brief_project: uniq(state.briefs.map((b) => b.projectName)),
      dl_brief_engineer: uniq([state.companyProfile.engineer, ...state.briefs.map((b) => b.preparedBy)]),
      dl_brief_refcode: uniq([
        ...state.briefs.map((b) => b.refDesignCode),
        ...state.briefs.flatMap((b) => (b.specs || []).map((s) => s.refDesignCode)),
      ]),
      dl_brief_contact: uniq([
        ...state.briefs.map((b) => b.contactInfo),
        ...state.customers.map((c) => (c.name && c.phone ? `${c.name} — ${c.phone}` : c.name || '')),
      ]),
      dl_brief_headernote: uniq(state.briefs.map((b) => b.headerNote)),
      dl_brief_cadfolder: uniq(state.briefs.map((b) => b.cadFolder)),
      dl_spec_labels: uniq([
        ...QLKHDB.DEFAULT_SPEC_TEMPLATE.map((s) => s.label),
        ...state.optionalSpecs.map((s) => s.label),
        ...state.briefs.flatMap((b) => (b.specs || []).map((s) => s.label)),
      ]),
      dl_spec_notes: uniq(state.briefs.flatMap((b) => (b.specs || []).map((s) => s.note))),
    };

    // Collect learned values per spec label
    const specValuesBySlug = {};
    for (const b of state.briefs) {
      for (const s of b.specs || []) {
        const val = (s.value || '').trim();
        if (!val) continue;
        if (s.key && keyToBuiltIn[s.key]) {
          appendUniqueOptionsToDatalist(keyToBuiltIn[s.key], [val]);
        } else {
          const slug = specSlug(s.label);
          if (!specValuesBySlug[slug]) specValuesBySlug[slug] = [];
          specValuesBySlug[slug].push(val);
        }
      }
    }
    for (const [slug, vals] of Object.entries(specValuesBySlug)) {
      dynamicMap[slug] = uniq(vals);
    }

    const container = $('#dynamicDatalists');
    if (!container) return;
    container.innerHTML = Object.entries(dynamicMap)
      .map(
        ([id, vals]) =>
          `<datalist id="${esc(id)}">${vals.map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>`
      )
      .join('');
  }

  function populateCustomerSelects() {
    const filterSel = $('#briefFilterCustomer');
    const prevFilter = filterSel.value;
    filterSel.innerHTML =
      '<option value="">Tất cả Cty / Khách hàng</option>' +
      state.customers.map((c) => `<option value="${esc(c.id)}">${esc(getCustomerLabel(c.id))}</option>`).join('');
    filterSel.value = prevFilter;

    const formSel = $('#briefCustomerId');
    const prevForm = formSel.value;
    formSel.innerHTML =
      '<option value="">-- Chọn Cty / Khách hàng --</option>' +
      state.customers.map((c) => `<option value="${esc(c.id)}">${esc(c.code)} — ${esc(getCustomerLabel(c.id))}</option>`).join('');
    if (prevForm) formSel.value = prevForm;
  }

  function switchView(viewName) {
    state.currentView = viewName;
    $$('.nav-item[data-view]').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === viewName));
    $$('.view').forEach((sec) => sec.classList.toggle('active', sec.id === `view-${viewName}`));
    $('#sidebar').classList.remove('open');
    $('#sidebarBackdrop').classList.remove('open');
    renderAllViews();
  }

  function renderAllViews() {
    renderDashboard();
    renderBriefsList();
    renderProjectsList();
    renderCustomersList();
  }

  // ==================== DASHBOARD ====================
  function renderDashboard() {
    const totalCustomers = state.customers.length;
    const totalBriefs = state.briefs.length;
    const inProgress = state.briefs.filter((b) => ['tiep_nhan', 'dang_thiet_ke', 'cho_duyet', 'chinh_sua'].includes(b.status)).length;
    const incompleteCount = state.briefs.filter((b) => !validateBriefCompleteness(b, getCustomer(b.customerId)).isComplete).length;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const urgentCount = state.briefs.filter((b) => {
      if (!b.deadline || b.status === 'hoan_thanh' || b.status === 'tam_dung') return false;
      const dl = new Date(b.deadline + 'T00:00:00');
      return (dl - today) / 86400000 <= 3;
    }).length;

    $('#dashboardStats').innerHTML = `
      <div class="stat-card accent-blue">
        <div class="stat-label">Tổng khách hàng (Cty)</div>
        <div class="stat-value">${totalCustomers}</div>
        <div class="stat-sub">Hồ sơ đang lưu</div>
      </div>
      <div class="stat-card accent-amber">
        <div class="stat-label">Phiếu đang xử lý</div>
        <div class="stat-value">${inProgress}</div>
        <div class="stat-sub">Trên tổng ${totalBriefs} phiếu</div>
      </div>
      <div class="stat-card accent-red">
        <div class="stat-label">Thiếu thông tin / Nháp</div>
        <div class="stat-value">${incompleteCount}</div>
        <div class="stat-sub">Cần bổ sung để xuất phiếu</div>
      </div>
      <div class="stat-card accent-green">
        <div class="stat-label">Sắp đến hạn (≤ 3 ngày)</div>
        <div class="stat-value">${urgentCount}</div>
        <div class="stat-sub">Cần ưu tiên thiết kế</div>
      </div>
    `;

    const activeBriefs = state.briefs
      .filter((b) => b.status !== 'hoan_thanh' && b.status !== 'tam_dung')
      .sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'))
      .slice(0, 6);

    const activeEl = $('#dashboardActiveBriefs');
    if (activeBriefs.length === 0) {
      activeEl.innerHTML = `<div class="empty-state">Chưa có phiếu yêu cầu nào đang mở. Nhấn <strong>+ Tạo phiếu yêu cầu</strong> để bắt đầu.</div>`;
    } else {
      activeEl.innerHTML = activeBriefs
        .map((b) => {
          const dl = deadlineStatus(b.deadline, b.status);
          const v = validateBriefCompleteness(b, getCustomer(b.customerId));
          return `
            <div class="mini-row ${!v.isComplete ? 'row-incomplete' : ''}" data-open-brief="${esc(b.id)}">
              <div style="flex:1;min-width:0">
                <div class="mini-row-title">
                  <span class="code-pill">${esc(b.code)}</span> ${esc(getCustomerCompanyOnly(b.customerId))}${b.projectName ? ` • <span style="font-weight:500;color:var(--text-muted)">${esc(b.projectName)}</span>` : ''}
                  ${!v.isComplete ? '<span class="badge prio-khan_cap" style="margin-left:4px">Thiếu TT</span>' : ''}
                </div>
                <div style="margin:4px 0">${buildBriefSummaryHtml(b)}</div>
                <div class="mini-row-meta">📅 Tạo: <strong>${formatDate(b.receivedDate)}</strong> • <span class="${dl.cls}">Hạn: ${dl.label}</span></div>
              </div>
              <span class="badge status-${esc(b.status)}" style="flex-shrink:0">${esc(STATUS_MAP[b.status] || b.status)}</span>
            </div>
          `;
        })
        .join('');
    }

    const recentCustomers = state.customers.slice(0, 6);
    const custEl = $('#dashboardRecentCustomers');
    if (recentCustomers.length === 0) {
      custEl.innerHTML = `<div class="empty-state">Chưa có khách hàng nào.</div>`;
    } else {
      custEl.innerHTML = recentCustomers
        .map((c) => {
          const count = state.briefs.filter((b) => b.customerId === c.id).length;
          return `
            <div class="mini-row" data-open-customer="${esc(c.id)}">
              <div>
                <div class="mini-row-title">${esc(c.company || c.name)}</div>
                <div class="mini-row-meta">${esc(c.name || '')}${c.phone ? ` • ${esc(c.phone)}` : ''}</div>
              </div>
              <span class="badge prio-trung_binh">${count} phiếu</span>
            </div>
          `;
        })
        .join('');
    }
  }

  // ==================== CAPACITY ±15% MATCHER & FILTERED BRIEFS ====================
  function matchesCapacityRange(capStr, targetKw) {
    if (!targetKw || Number.isNaN(targetKw) || targetKw <= 0) return true;
    const nums = (String(capStr || '').match(/\d+(?:[.,]\d+)?/g) || [])
      .map((n) => parseFloat(n.replace(',', '.')))
      .filter((n) => !Number.isNaN(n) && n > 0);
    if (nums.length === 0) return false;
    const low = targetKw * 0.85;
    const high = targetKw * 1.15;
    if (nums.some((n) => n >= low && n <= high)) return true;
    if (nums.length >= 2) {
      const minV = Math.min(...nums);
      const maxV = Math.max(...nums);
      if (targetKw >= minV && targetKw <= maxV) return true;
    }
    return false;
  }

  function getFilteredBriefs() {
    const q = ($('#briefSearch').value || '').trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const capTarget = parseFloat($('#briefFilterCap').value);
    const equipF = ($('#briefFilterEquip').value || '').toLowerCase();
    const refF = ($('#briefFilterRef').value || '').toLowerCase();
    const statusF = $('#briefFilterStatus').value;
    const custF = $('#briefFilterCustomer').value;
    const prioF = $('#briefFilterPriority').value;
    const dateFrom = ($('#briefFilterDateFrom') ? $('#briefFilterDateFrom').value : '').trim();
    const dateTo = ($('#briefFilterDateTo') ? $('#briefFilterDateTo').value : '').trim();
    const monthF = ($('#briefFilterMonth') ? $('#briefFilterMonth').value : '').trim();
    const yearF = ($('#briefFilterYear') ? $('#briefFilterYear').value : '').trim();

    return state.briefs.filter((b) => {
      if (statusF && b.status !== statusF) return false;
      if (custF && b.customerId !== custF) return false;
      if (prioF && b.priority !== prioF) return false;

      // Lọc theo thời gian (Từ ngày / Đến ngày / Tháng / Năm tạo phiếu)
      const recDate = (b.receivedDate || '').slice(0, 10);
      if (dateFrom && (!recDate || recDate < dateFrom)) return false;
      if (dateTo && (!recDate || recDate > dateTo)) return false;
      if (monthF && (!recDate || recDate.slice(5, 7) !== monthF)) return false;
      if (yearF && (!recDate || recDate.slice(0, 4) !== yearF)) return false;

      if (!Number.isNaN(capTarget) && capTarget > 0) {
        const capAll = (b.specs || []).filter((s) => isCapacitySpecRow(s)).map((s) => s.value).join(' ');
        if (!matchesCapacityRange(capAll || getSpecVal(b, 'capacity'), capTarget)) return false;
      }
      if (equipF) {
        const groupTitles = (b.specs || []).filter((s) => s.isGroupHeader).map((s) => s.label).join(' ');
        const normTitle = `${b.title || ''} ${groupTitles}`.toLowerCase().replace(/\s*-\s*/g, ' ');
        if (!normTitle.includes(equipF)) return false;
      }
      if (refF) {
        const refAll = (b.specs || []).filter((s) => isRefrigerantSpecRow(s)).map((s) => s.value).join(' ').toLowerCase();
        if (!(refAll || (getSpecVal(b, 'refrigerant') || '').toLowerCase()).includes(refF)) return false;
      }
      if (tokens.length > 0) {
        const custName = getCustomerLabel(b.customerId).toLowerCase();
        const specText = (b.specs || []).map((s) => `${s.label} ${s.value} ${s.note}`).join(' ');
        const dateText = `${b.receivedDate || ''} ${formatDate(b.receivedDate)}`;
        const hay = `${b.code} ${b.projectName || ''} ${b.cadFolder || ''} ${b.title} ${b.quantity} ${b.unit} ${specText} ${b.description} ${custName} ${dateText}`.toLowerCase();
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
  }

  // ==================== BRIEFS LIST (CARDS & TABLE) ====================
  function setBriefViewMode(mode) {
    state.briefViewMode = mode === 'table' ? 'table' : 'cards';
    localStorage.setItem('qlkh_brief_view', state.briefViewMode);
    const btnC = $('#btnBriefViewCards');
    const btnT = $('#btnBriefViewTable');
    if (btnC) btnC.classList.toggle('active', state.briefViewMode === 'cards');
    if (btnT) btnT.classList.toggle('active', state.briefViewMode === 'table');
    renderBriefsList();
  }

  function syncQuickFilterTiepNhanBtns() {
    const tiepNhanCount = state.briefs.filter((b) => b.status === 'tiep_nhan').length;
    const btnBrief = $('#btnQuickFilterTiepNhan');
    const cntBrief = $('#quickFilterTiepNhanCount');
    if (cntBrief) cntBrief.textContent = tiepNhanCount;
    if (btnBrief) {
      const statusSel = $('#briefFilterStatus');
      btnBrief.classList.toggle('active', Boolean(statusSel && statusSel.value === 'tiep_nhan'));
    }
    const btnProj = $('#btnProjectFilterTiepNhan');
    const cntProj = $('#projectFilterTiepNhanCount');
    const projTiepNhanCount = state.briefs.filter((b) => b.status === 'tiep_nhan' && (b.projectName || '').trim()).length;
    if (cntProj) cntProj.textContent = projTiepNhanCount;
    if (btnProj) {
      btnProj.classList.toggle('active', Boolean(state.projectOnlyTiepNhan));
    }
  }

  function renderBriefsList() {
    syncQuickFilterTiepNhanBtns();
    const filtered = getFilteredBriefs()
      .slice()
      .sort((a, b) => {
        const rankA = STATUS_SORT_ORDER[a.status] || 99;
        const rankB = STATUS_SORT_ORDER[b.status] || 99;
        if (rankA !== rankB) return rankA - rankB;
        return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
      });
    const container = $('#briefsList');
    const btnC = $('#btnBriefViewCards');
    const btnT = $('#btnBriefViewTable');
    if (btnC) btnC.classList.toggle('active', state.briefViewMode === 'cards');
    if (btnT) btnT.classList.toggle('active', state.briefViewMode === 'table');

    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state" style="grid-column:1/-1">Không tìm thấy phiếu mẫu nào khớp điều kiện tra cứu. Nhấn <strong>+ Tạo phiếu mới</strong> để tạo thiết kế mới từ đầu.</div>`;
      return;
    }

    if (state.briefViewMode === 'table') {
      const rowsHtml = filtered
        .map((b) => {
          const dl = deadlineStatus(b.deadline, b.status);
          const v = validateBriefCompleteness(b, getCustomer(b.customerId));
          const { hasGroups, items } = getBriefProductSummaries(b);

          const equipCellHtml = hasGroups
            ? items.map((it) => `<div class="tbl-sub-line"><strong>▸ ${esc(it.name)}</strong></div>`).join('')
            : `<strong>${esc(items[0].name || b.title)}</strong>`;

          const capCellHtml = items
            .map((it) => {
              if (!it.caps.length) return `<div class="tbl-sub-line">—</div>`;
              const pills = it.caps
                .map((c) => {
                  const dtInfo = getDesignTypeInfo(c.capColor);
                  return `<span class="table-cap-pill" style="background:${dtInfo.capBg};color:${dtInfo.capText};border:1px solid ${dtInfo.borderColor}">${esc(c.value)}</span>`;
                })
                .join(' ');
              return `<div class="tbl-sub-line">${pills}</div>`;
            })
            .join('');

          const refCellHtml = items
            .map((it) => `<div class="tbl-sub-line">${esc(it.refrigerant || '—')}</div>`)
            .join('');

          return `
            <tr class="${!v.isComplete ? 'row-incomplete' : ''}" data-open-brief="${esc(b.id)}">
              <td>
                <span class="code-pill">${esc(b.code)}</span>
                ${!v.isComplete ? `<div style="font-size:11px;color:var(--danger);font-weight:600;margin-top:2px">⚠ Thiếu ${v.missing.length} mục</div>` : ''}
              </td>
              <td style="white-space:nowrap">${formatDate(b.receivedDate)}</td>
              <td>
                <strong>${esc(getCustomerCompanyOnly(b.customerId))}</strong>
                ${b.projectName ? `<div style="font-size:11.5px;color:var(--text-muted)">${esc(b.projectName)}</div>` : ''}
              </td>
              <td>${equipCellHtml}</td>
              <td>${capCellHtml}</td>
              <td>${refCellHtml}</td>
              <td><span class="badge status-${esc(b.status)}">${esc(STATUS_MAP[b.status] || b.status)}</span></td>
              <td class="${dl.cls}" style="white-space:nowrap">${dl.label}</td>
              <td style="white-space:nowrap">
                <button type="button" class="btn btn-reuse-green btn-sm" style="padding:3px 7px;font-size:11.5px" data-reuse-brief="${esc(b.id)}" title="Dùng lại mẫu (màu xanh)">🟢</button>
                <button type="button" class="btn btn-reuse-yellow btn-sm" style="padding:3px 7px;font-size:11.5px" data-clone-edit-brief="${esc(b.id)}" title="Nhân bản sửa (màu vàng)">🟡</button>
              </td>
            </tr>
          `;
        })
        .join('');

      container.innerHTML = `
        <div class="briefs-table-wrap">
          <table class="briefs-data-table">
            <thead>
              <tr>
                <th>Mã YC</th>
                <th>Ngày tạo</th>
                <th>Khách hàng / Dự án</th>
                <th>Loại dàn</th>
                <th>Công suất</th>
                <th>Môi chất</th>
                <th>Trạng thái</th>
                <th>Hạn giao</th>
                <th>Nhân bản</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered
      .map((b) => {
        const dl = deadlineStatus(b.deadline, b.status);
        const linkCount = (b.driveLinks || []).length;
        const v = validateBriefCompleteness(b, getCustomer(b.customerId));
        const primaryCap = getBriefPrimaryCapRow(b);
        const dtKey = getRowCapColor(primaryCap, b.designType);
        const dtInfo = getDesignTypeInfo(dtKey);
        return `
          <article class="brief-card ${!v.isComplete ? 'card-incomplete' : ''}" data-open-brief="${esc(b.id)}">
            <div class="brief-card-top">
              <span class="code-pill">${esc(b.code)} ${b.revision ? `• ${esc(b.revision)}` : ''}</span>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <span class="badge badge-design-${esc(dtKey)}">${esc(dtInfo.label)}</span>
                ${v.isComplete
            ? '<span class="badge status-hoan_thanh">✓ Đủ TT</span>'
            : `<span class="badge prio-khan_cap">⚠ Thiếu ${v.missing.length}</span>`
          }
                <span class="badge status-${esc(b.status)}">${esc(STATUS_MAP[b.status] || b.status)}</span>
              </div>
            </div>
            <h3 class="brief-title">${esc(b.title)}</h3>
            <div class="brief-customer">🏭 <strong>Cty: ${esc(getCustomerCompanyOnly(b.customerId))}</strong>${b.projectName ? ` • ${esc(b.projectName)}` : ''}</div>
            ${buildBriefSummaryHtml(b)}
            <div class="brief-card-footer">
              <span>📅 Tạo: <strong>${formatDate(b.receivedDate)}</strong> • <span class="${dl.cls}">Hạn: ${dl.label}</span></span>
              <span>${linkCount ? `🔗 ${linkCount} tài liệu` : ''}</span>
            </div>
            <div class="brief-card-actions">
              <button type="button" class="btn btn-reuse-green btn-sm" data-reuse-brief="${esc(b.id)}" title="Tạo phiếu mới dùng lại mẫu này (hàng Công suất màu xanh)">🟢 Dùng lại mẫu</button>
              <button type="button" class="btn btn-reuse-yellow btn-sm" data-clone-edit-brief="${esc(b.id)}" title="Nhân bản sang phiếu mới để chỉnh sửa (tự tô nâu nhạt dòng thay đổi)">🟡 Nhân bản sửa</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // ==================== PROJECTS / ORDERS GROUPING VIEW (MỤC 4) ====================
  function buildProjectGroups() {
    const map = new Map();
    for (const b of state.briefs) {
      const proj = (b.projectName || '').trim();
      if (!proj) continue;
      const key = `${b.customerId}::${proj}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          customerId: b.customerId,
          projectName: proj,
          briefs: [],
        });
      }
      map.get(key).briefs.push(b);
    }
    return Array.from(map.values()).sort((a, b) => b.briefs.length - a.briefs.length);
  }

  function renderProjectsList() {
    syncQuickFilterTiepNhanBtns();
    const groups = buildProjectGroups();
    const namedCount = groups.filter((g) => g.projectName).length;
    const badge = $('#badgeProjectCount');
    if (badge) badge.textContent = namedCount;

    const q = ($('#projectSearch') ? $('#projectSearch').value : '').trim().toLowerCase();
    const onlyTN = Boolean(state.projectOnlyTiepNhan);
    const filtered = groups
      .map((g) => (onlyTN ? { ...g, briefs: g.briefs.filter((b) => b.status === 'tiep_nhan') } : g))
      .filter((g) => {
        if (onlyTN && g.briefs.length === 0) return false;
        if (!q) return true;
        const comp = getCustomerCompanyOnly(g.customerId).toLowerCase();
        const titles = g.briefs.map((b) => `${b.code} ${b.title}`).join(' ').toLowerCase();
        return `${g.projectName} ${comp} ${titles}`.toLowerCase().includes(q);
      });

    const container = $('#projectsList');
    if (!container) return;
    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state">Chưa có dự án nào phù hợp.</div>`;
      return;
    }

    container.innerHTML = filtered
      .map((g) => {
        const comp = getCustomerCompanyOnly(g.customerId);
        const totalQty = g.briefs.reduce((acc, b) => acc + (parseFloat(b.quantity) || 0), 0);
        const displayTitle = g.projectName ? `${g.projectName}` : `Phiếu lẻ chưa gắn dự án`;
        return `
          <div class="project-group-card">
            <div class="project-group-header">
              <div>
                <div class="project-group-title">📁 ${esc(displayTitle)}</div>
                <div class="project-group-sub">Khách hàng: <strong>${esc(comp)}</strong> • ${g.briefs.length} hạng mục thiết bị (${totalQty} bộ/cái)</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-outline btn-sm" data-export-project-excel="${esc(g.key)}">📊 Xuất Excel dự án</button>
                <button type="button" class="btn btn-primary btn-sm" data-add-brief-to-project="${esc(g.key)}">+ Thêm thiết bị</button>
              </div>
            </div>
            <div class="project-group-body">
              ${g.briefs
            .map((b) => {
              const cap = getSpecVal(b, 'capacity');
              const ref = getSpecVal(b, 'refrigerant');
              const primaryCap = getBriefPrimaryCapRow(b);
              const dtInfo = getDesignTypeInfo(getRowCapColor(primaryCap, b.designType));
              return `
                    <div class="mini-row" data-open-brief="${esc(b.id)}">
                      <div>
                        <div class="mini-row-title">
                          <span class="code-pill">${esc(b.code)}</span> ${esc(b.title)}
                          <span class="spec-chip" style="margin-left:6px;background:${dtInfo.capBg};color:${dtInfo.capText};font-weight:700">${esc(cap || '—')} kW • ${esc(b.quantity || '1')} ${esc(b.unit || 'bộ')}</span>
                        </div>
                        <div class="mini-row-meta">${ref ? `MC: ${esc(ref)} • ` : ''}Ngày: ${formatDate(b.receivedDate)} • Hạn: ${formatDate(b.deadline)}</div>
                      </div>
                      <span class="badge status-${esc(b.status)}">${esc(STATUS_MAP[b.status] || b.status)}</span>
                    </div>
                  `;
            })
            .join('')}
            </div>
          </div>
        `;
      })
      .join('');
  }

  function exportProjectToExcel(projectKey) {
    const group = buildProjectGroups().find((g) => g.key === projectKey);
    if (!group) return;
    const comp = getCustomerCompanyOnly(group.customerId);
    const projTitle = group.projectName || `Tong_hop_${comp}`;

    const tablesHtml = group.briefs
      .map((b, bIdx) => {
        const specs = b.specs || [];
        const rows = specs
          .map((s, idx) => {
            const isCap = isCapacitySpecRow(s);
            const rowDt = getDesignTypeInfo(getRowCapColor(s, b.designType));
            const bg = isCap
              ? `background:${rowDt.capBg};color:${rowDt.capText};font-weight:bold;`
              : s.highlight
                ? 'background:#EDE0D4;color:#432818;font-weight:bold;'
                : idx % 2 === 1
                  ? 'background:#F1F5F9;'
                  : 'background:#FFFFFF;';
            return `
              <tr>
                <td style="${bg}font-weight:bold;border:1px solid #CBD5E1;padding:6px 10px;">- ${esc(s.label)}</td>
                <td style="${bg}text-align:center;font-weight:bold;border:1px solid #CBD5E1;padding:6px 10px;">${esc(s.value)}</td>
                <td style="${bg}border:1px solid #CBD5E1;padding:6px 10px;">${esc(s.note || '')}</td>
              </tr>`;
          })
          .join('');
        return `
          <tr><td colspan="3" style="height:14px;"></td></tr>
          <tr>
            <td colspan="2" style="background:#FFFFFF;color:#0F172A;font-weight:bold;font-size:11.5pt;border:1px solid #94A3B8;padding:7px 10px;">${bIdx + 1}. ${esc(b.title)} (${esc(b.quantity || '—')} ${esc(b.unit || 'bộ')})</td>
            <td style="background:#FFFFFF;color:#1D4ED8;font-family:Consolas,monospace;font-weight:bold;text-align:right;border:1px solid #94A3B8;padding:7px 10px;">${esc(b.code)} • ${formatDate(b.receivedDate)}</td>
          </tr>
          <tr>
            <th colspan="2" style="background:#F1F5F9;border:1px solid #CBD5E1;padding:6px;text-align:center;">THÔNG SỐ</th>
            <th style="background:#F1F5F9;border:1px solid #CBD5E1;padding:6px;text-align:center;">LƯU Ý</th>
          </tr>
          ${rows}
        `;
      })
      .join('');

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8" /></head>
      <body>
        <table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10.5pt;width:760px;">
          <tr><td colspan="3" style="font-size:13.5pt;font-weight:bold;padding:8px 10px;background:#F8FAFC;border:1px solid #CBD5E1;">DỰ ÁN: ${esc(projTitle)} — KHÁCH HÀNG: ${esc(comp)} (${group.briefs.length} hạng mục)</td></tr>
          ${tablesHtml}
        </table>
      </body>
      </html>`;
    const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const safeName = projTitle.replace(/[^\w\u00C0-\u1EF9-]+/g, '_');
    triggerDownload(blob, `Du_An_${safeName}.xls`);
    toast(`Đã xuất Excel tổng hợp ${group.briefs.length} thiết bị của dự án!`, 'success');
  }

  // ==================== MONTHLY SUMMARY EXCEL EXPORT (MỤC 5) ====================
  function parsePositiveNumber(str) {
    const m = String(str || '').trim().match(/^(\d+(?:[.,]\d+)?)/);
    if (!m) return 0;
    const n = parseFloat(m[1].replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function parseCapacityKw(capStr) {
    const raw = String(capStr || '').trim();
    if (!raw) return 0;
    const low = raw.toLowerCase();
    if (/\b(hp|btu|rt|ton|tấn|kg\/h|kg\/giờ|tr)\b/i.test(low)) return 0;
    const nums = raw.match(/\d+(?:[.,]\d+)?/g);
    if (!nums || nums.length !== 1) return 0;
    const n = parseFloat(nums[0].replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function formatSummaryNum(n) {
    if (!Number.isFinite(n)) return '0';
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
  }

  function exportMonthlySummaryExcel() {
    const mSel = ($('#exportMonthSelect') ? $('#exportMonthSelect').value : '').trim();
    const ySel = ($('#exportYearSelect') ? $('#exportYearSelect').value : '').trim();
    let list = getFilteredBriefs();
    let titleSuffix = 'TAT_CA';
    let heading = 'BẢNG TỔNG HỢP PHIẾU YÊU CẦU THIẾT KẾ';

    if (mSel && ySel) {
      list = state.briefs.filter((b) => (b.receivedDate || '').startsWith(`${ySel}-${mSel}`));
      titleSuffix = `T${mSel}_${ySel}`;
      heading = `BẢNG TỔNG HỢP PHIẾU YÊU CẦU THIẾT KẾ — THÁNG ${mSel}/${ySel}`;
    } else if (!mSel && ySel) {
      list = state.briefs.filter((b) => (b.receivedDate || '').startsWith(`${ySel}-`));
      titleSuffix = `NAM_${ySel}`;
      heading = `BẢNG TỔNG HỢP PHIẾU YÊU CẦU THIẾT KẾ — NĂM ${ySel}`;
    } else if (mSel && !ySel) {
      list = state.briefs.filter((b) => (b.receivedDate || '').slice(5, 7) === mSel);
      titleSuffix = `T${mSel}_TAT_CA_NAM`;
      heading = `BẢNG TỔNG HỢP PHIẾU YÊU CẦU THIẾT KẾ — THÁNG ${mSel} (TẤT CẢ CÁC NĂM)`;
    }

    if (list.length === 0) {
      toast('Không có phiếu nào trong khoảng thời gian đã chọn để xuất!', 'error');
      return;
    }

    // Tách chính xác từng hạng mục / dòng công suất kèm đúng số lượng của dòng đó
    const exportRows = [];
    list.forEach((b) => {
      const { items } = getBriefProductSummaries(b);
      const unitStr = (b.unit || '').trim();
      const fallbackRef = getSpecVal(b, 'refrigerant');

      items.forEach((item) => {
        const equipName = item.name || b.title || '';
        const refVal = item.refrigerant || fallbackRef || '';
        if (item.caps && item.caps.length > 0) {
          item.caps.forEach((cap) => {
            const qtyRaw = (cap.qty || '').trim() || (item.qty || '').trim() || (items.length === 1 && item.caps.length === 1 ? (b.quantity || '').trim() : '');
            exportRows.push({
              brief: b,
              equipName,
              qtyRaw,
              unit: unitStr,
              capValue: cap.value || '',
              capColor: cap.capColor || b.designType,
              refrigerant: refVal,
            });
          });
        } else {
          const qtyRaw = (item.qty || '').trim() || (items.length === 1 ? (b.quantity || '').trim() : '');
          exportRows.push({
            brief: b,
            equipName,
            qtyRaw,
            unit: unitStr,
            capValue: '',
            capColor: b.designType,
            refrigerant: refVal,
          });
        }
      });
    });

    let totalQty = 0;
    let totalKwWeighted = 0;

    const rowsHtml = exportRows
      .map((row, idx) => {
        const b = row.brief;
        const bg = idx % 2 === 1 ? 'background:#F8FAFC;' : 'background:#FFFFFF;';
        const qtyNum = parsePositiveNumber(row.qtyRaw);
        const capKw = parseCapacityKw(row.capValue);
        if (qtyNum > 0) totalQty += qtyNum;
        if (capKw > 0) totalKwWeighted += capKw * (qtyNum > 0 ? qtyNum : 1);

        const qtyDisplay = row.qtyRaw
          ? row.unit && !row.qtyRaw.toLowerCase().includes(row.unit.toLowerCase())
            ? `${row.qtyRaw} ${row.unit}`
            : row.qtyRaw
          : '';

        const dtInfo = row.capValue ? getDesignTypeInfo(row.capColor) : null;
        const capStyle = dtInfo
          ? `background:${dtInfo.capBg};color:${dtInfo.capText};text-align:center;font-weight:bold;border:1px solid #CBD5E1;padding:6px;`
          : `${bg}text-align:center;font-weight:bold;border:1px solid #CBD5E1;padding:6px;`;

        return `
          <tr>
            <td style="${bg}text-align:center;border:1px solid #CBD5E1;padding:6px;">${idx + 1}</td>
            <td style="${bg}font-family:Consolas,monospace;font-weight:bold;color:#1D4ED8;border:1px solid #CBD5E1;padding:6px;">${esc(b.code)}</td>
            <td style="${bg}text-align:center;border:1px solid #CBD5E1;padding:6px;">${formatDate(b.receivedDate)}</td>
            <td style="${bg}font-weight:bold;border:1px solid #CBD5E1;padding:6px;">${esc(getCustomerCompanyOnly(b.customerId))}</td>
            <td style="${bg}border:1px solid #CBD5E1;padding:6px;">${esc(b.projectName || '')}</td>
            <td style="${bg}font-weight:bold;border:1px solid #CBD5E1;padding:6px;">${esc(row.equipName)}</td>
            <td style="${bg}text-align:center;font-weight:bold;border:1px solid #CBD5E1;padding:6px;">${esc(qtyDisplay)}</td>
            <td style="${capStyle}">${esc(row.capValue)}</td>
            <td style="${bg}text-align:center;border:1px solid #CBD5E1;padding:6px;">${esc(row.refrigerant)}</td>
            <td style="${bg}text-align:center;border:1px solid #CBD5E1;padding:6px;">${esc(STATUS_MAP[b.status] || b.status)}</td>
            <td style="${bg}text-align:center;border:1px solid #CBD5E1;padding:6px;">${formatDate(b.deadline)}</td>
            <td style="${bg}font-family:Consolas,monospace;font-size:9pt;border:1px solid #CBD5E1;padding:6px;">${esc(b.cadFolder || '')}</td>
          </tr>`;
      })
      .join('');

    const summaryFooterHtml = `
      <tr>
        <td colspan="6" style="background:#EFF6FF;font-weight:bold;color:#0F172A;border:1px solid #94A3B8;padding:7px 8px;text-align:right;">TỔNG CỘNG (${list.length} phiếu / ${exportRows.length} hạng mục):</td>
        <td style="background:#EFF6FF;font-weight:bold;color:#1D4ED8;border:1px solid #94A3B8;padding:7px 6px;text-align:center;">${totalQty > 0 ? formatSummaryNum(totalQty) : ''}</td>
        <td style="background:#EFF6FF;font-weight:bold;color:#1D4ED8;border:1px solid #94A3B8;padding:7px 6px;text-align:center;">${totalKwWeighted > 0 ? `${formatSummaryNum(totalKwWeighted)} kW (SL×CS)` : ''}</td>
        <td colspan="4" style="background:#EFF6FF;border:1px solid #94A3B8;padding:7px 6px;"></td>
      </tr>`;

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8" /></head>
      <body>
        <table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10pt;">
          <tr><td colspan="12" style="font-size:13pt;font-weight:bold;padding:8px;color:#0F172A;">${esc(heading)} (${list.length} phiếu — ${exportRows.length} hạng mục)</td></tr>
          <tr>
            <th style="background:#E2E8F0;border:1px solid #94A3B8;padding:6px;">STT</th>
            <th style="background:#E2E8F0;border:1px solid #94A3B8;padding:6px;">Mã YC</th>
            <th style="background:#E2E8F0;border:1px solid #94A3B8;padding:6px;">Ngày lập</th>
            <th style="background:#E2E8F0;border:1px solid #94A3B8;padding:6px;">Khách hàng</th>
            <th style="background:#E2E8F0;border:1px solid #94A3B8;padding:6px;">Dự án / Công trình</th>
            <th style="background:#E2E8F0;border:1px solid #94A3B8;padding:6px;">Thiết bị</th>
            <th style="background:#E2E8F0;border:1px solid #94A3B8;padding:6px;">Số lượng</th>
            <th style="background:#E2E8F0;border:1px solid #94A3B8;padding:6px;">Công suất</th>
            <th style="background:#E2E8F0;border:1px solid #94A3B8;padding:6px;">Môi chất</th>
            <th style="background:#E2E8F0;border:1px solid #94A3B8;padding:6px;">Trạng thái</th>
            <th style="background:#E2E8F0;border:1px solid #94A3B8;padding:6px;">Hạn giao</th>
            <th style="background:#E2E8F0;border:1px solid #94A3B8;padding:6px;">Thư mục CAD</th>
          </tr>
          ${rowsHtml}
          ${summaryFooterHtml}
        </table>
      </body>
      </html>`;

    const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    triggerDownload(blob, `Tong_Hop_DesignBrief_${titleSuffix}.xls`);
    toast(`Đã xuất bảng tổng hợp Excel (${list.length} phiếu, ${exportRows.length} hạng mục)!`, 'success');
  }

  // ==================== CUSTOMERS LIST ====================
  function renderCustomersList() {
    const q = ($('#customerSearch').value || '').trim().toLowerCase();
    const filtered = state.customers.filter((c) => {
      if (!q) return true;
      const hay = `${c.code} ${c.company} ${c.name} ${c.phone} ${c.email} ${c.industry} ${c.address}`.toLowerCase();
      return hay.includes(q);
    });

    const container = $('#customersList');
    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state" style="grid-column:1/-1">Không tìm thấy khách hàng nào.</div>`;
      return;
    }

    container.innerHTML = filtered
      .map((c) => {
        const count = state.briefs.filter((b) => b.customerId === c.id).length;
        return `
          <article class="customer-card" data-open-customer="${esc(c.id)}">
            <div class="customer-card-header">
              <div>
                <h3 class="customer-name">${esc(c.company || c.name)}</h3>
                <div class="customer-company">${esc(c.name || '—')}</div>
              </div>
              <span class="code-pill">${esc(c.code)}</span>
            </div>
            ${c.phone || c.email ? `<div class="customer-info-line">📞 ${esc(c.phone || '—')}${c.email ? ` • ✉ ${esc(c.email)}` : ''}</div>` : ''}
            ${c.industry ? `<div class="customer-info-line">🏭 ${esc(c.industry)}</div>` : ''}
            ${c.address ? `<div class="customer-info-line">📍 ${esc(c.address)}</div>` : ''}
            <div class="customer-card-footer">
              <span class="badge prio-trung_binh">${count} phiếu yêu cầu</span>
              <button class="btn-link" data-new-brief-for="${esc(c.id)}">+ Tạo phiếu</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // ==================== COMPANY PROFILE ====================
  function openCompanyProfileModal() {
    const p = state.companyProfile;
    $('#profName').value = p.name || '';
    $('#profTagline').value = p.tagline || '';
    $('#profEngineer').value = p.engineer || '';
    $('#profPhone').value = p.phone || '';
    $('#profEmail').value = p.email || '';
    $('#profAddress').value = p.address || '';
    openModal('modalCompanyProfile');
  }

  async function handleSaveCompanyProfile(e) {
    e.preventDefault();
    const profile = {
      name: $('#profName').value.trim(),
      tagline: $('#profTagline').value.trim(),
      engineer: $('#profEngineer').value.trim(),
      phone: $('#profPhone').value.trim(),
      email: $('#profEmail').value.trim(),
      address: $('#profAddress').value.trim(),
    };
    await QLKHDB.saveCompanyProfile(profile);
    state.companyProfile = profile;
    scheduleCloudPush();
    closeModal('modalCompanyProfile');
    if (state.activeDetailBriefId && $('#modalBriefDetail').classList.contains('open')) {
      openBriefDetail(state.activeDetailBriefId);
    }
    toast('Đã lưu thông tin đơn vị thiết kế!', 'success');
  }

  // ==================== CUSTOMER CRUD ====================
  function generateCustomerCode() {
    let maxNum = 0;
    for (const c of state.customers) {
      const m = (c.code || '').match(/KH-(\d+)/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    }
    return `KH-${String(maxNum + 1).padStart(3, '0')}`;
  }

  function openCustomerForm(customer = null) {
    $('#formCustomer').reset();
    $('#custId').value = customer ? customer.id : '';
    $('#modalCustomerTitle').textContent = customer ? `Chỉnh sửa khách hàng (${customer.code})` : 'Thêm khách hàng mới';
    if (customer) {
      $('#custCompany').value = customer.company || '';
      $('#custName').value = customer.name || '';
      $('#custPhone').value = customer.phone || '';
      $('#custEmail').value = customer.email || '';
      $('#custIndustry').value = customer.industry || '';
      $('#custAddress').value = customer.address || '';
      $('#custNotes').value = customer.notes || '';
    }
    openModal('modalCustomer');
  }

  async function handleSaveCustomer(e) {
    e.preventDefault();
    const id = $('#custId').value;
    const existing = id ? state.customers.find((c) => c.id === id) : null;
    const record = {
      id: id || QLKHDB.uid('cust'),
      code: existing ? existing.code : generateCustomerCode(),
      company: $('#custCompany').value.trim(),
      name: $('#custName').value.trim(),
      phone: $('#custPhone').value.trim(),
      email: $('#custEmail').value.trim(),
      industry: $('#custIndustry').value.trim(),
      address: $('#custAddress').value.trim(),
      notes: $('#custNotes').value.trim(),
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
    };
    await QLKHDB.saveCustomer(record);
    closeModal('modalCustomer');
    await reloadData();
    scheduleCloudPush();
    if ($('#modalBrief').classList.contains('open')) {
      $('#briefCustomerId').value = record.id;
      updateFormCompletenessIndicator();
    }
    toast(existing ? 'Đã cập nhật khách hàng' : 'Đã thêm khách hàng mới', 'success');
  }

  // ==================== CUSTOMER ORDERING HABITS ANALYZER ====================
  function analyzeCustomerHabits(customerId) {
    const cust = getCustomer(customerId);
    const list = state.briefs
      .filter((b) => b.customerId === customerId)
      .sort((a, b) => (b.receivedDate || b.createdAt || '').localeCompare(a.receivedDate || a.createdAt || ''));

    if (list.length === 0) return null;

    const mostFrequent = (values) => {
      const counts = new Map();
      for (const raw of values) {
        const v = (raw || '').trim();
        if (!v) continue;
        counts.set(v, (counts.get(v) || 0) + 1);
      }
      let best = '';
      let bestCount = 0;
      for (const [k, cnt] of counts.entries()) {
        if (cnt > bestCount) {
          best = k;
          bestCount = cnt;
        }
      }
      return best;
    };

    const habitKeys = [
      { key: 'refrigerant', label: 'Môi chất' },
      { key: 'tube', label: 'Ống' },
      { key: 'fins', label: 'Fins' },
      { key: 'operation', label: 'PP vận hành' },
      { key: 'defrost', label: 'Xả đá' },
      { key: 'fan', label: 'Quạt' },
    ];

    const favoriteSpecs = {};
    for (const h of habitKeys) {
      const val = mostFrequent(list.map((b) => getSpecVal(b, h.key)));
      if (val) favoriteSpecs[h.key] = { label: h.label, value: val };
    }

    const totalUnits = list.reduce((sum, b) => sum + (parseFloat(b.quantity) || 0), 0);
    const topEquip = mostFrequent(list.map((b) => b.title));
    const latestContact =
      (list.find((b) => (b.contactInfo || '').trim()) || {}).contactInfo ||
      (cust && cust.name && cust.phone ? `${cust.name} — ${cust.phone}` : '');

    return {
      totalBriefs: list.length,
      totalUnits,
      lastOrderDate: list[0].receivedDate || list[0].createdAt,
      topEquip,
      latestContact,
      favoriteSpecs,
    };
  }

  function updateCustomerHabitBanner() {
    const banner = $('#customerHabitBanner');
    if (!banner) return;
    const custId = $('#briefCustomerId').value;
    const isEditingExisting = Boolean($('#briefId').value);
    if (!custId || isEditingExisting) {
      banner.style.display = 'none';
      return;
    }
    const habit = analyzeCustomerHabits(custId);
    const favList = habit ? Object.values(habit.favoriteSpecs) : [];
    if (!habit || favList.length === 0) {
      banner.style.display = 'none';
      return;
    }
    const comp = getCustomerCompanyOnly(custId);
    banner.style.display = 'flex';
    banner.innerHTML = `
      <div>
        <strong>💡 Thói quen đặt hàng của ${esc(comp)}</strong> (${habit.totalBriefs} phiếu trước đó):
        <div class="habit-chips" style="margin-top:5px">
          ${habit.topEquip ? `<span class="habit-chip">Hay đặt: ${esc(habit.topEquip)}</span>` : ''}
          ${favList.map((f) => `<span class="habit-chip">${esc(f.label)}: ${esc(f.value)}</span>`).join('')}
        </div>
      </div>
      <button type="button" class="btn btn-primary btn-sm" id="btnApplyCustomerHabit">⚡ Áp dụng thói quen</button>
    `;
    const applyBtn = $('#btnApplyCustomerHabit');
    if (applyBtn) applyBtn.onclick = () => applyCustomerHabitToForm(custId);
  }

  function applyCustomerHabitToForm(custId) {
    const habit = analyzeCustomerHabits(custId);
    if (!habit) return;
    if (!($('#briefTitle').value || '').trim() && habit.topEquip) {
      $('#briefTitle').value = habit.topEquip;
      syncRoomSizeRowForEquipType();
    }
    if (!($('#briefContactInfo').value || '').trim() && habit.latestContact) {
      $('#briefContactInfo').value = habit.latestContact;
    }
    let applied = 0;
    for (const s of state.formSpecs) {
      const fav = habit.favoriteSpecs[s.key];
      if (fav && fav.value) {
        s.value = fav.value;
        applied++;
      }
    }
    renderSpecEditorRows();
    updateFormCompletenessIndicator(false);
    toast(`Đã tự động điền ${applied} thông số quen thuộc của ${getCustomerCompanyOnly(custId)}!`, 'success');
  }

  function openCustomerDetail(customerId) {
    const c = getCustomer(customerId);
    if (!c) return;
    const custBriefs = state.briefs.filter((b) => b.customerId === c.id);
    const habit = analyzeCustomerHabits(c.id);
    const favList = habit ? Object.values(habit.favoriteSpecs) : [];
    $('#custDetailTitle').textContent = `${c.code} — ${c.company || c.name}`;
    $('#custDetailBody').innerHTML = `
      <div class="spec-table">
        <div class="spec-cell"><div class="spec-cell-label">Tên Cty</div><div class="spec-cell-value">${esc(c.company || '—')}</div></div>
        <div class="spec-cell"><div class="spec-cell-label">Người đại diện / Liên hệ</div><div class="spec-cell-value">${esc(c.name || '—')}</div></div>
        <div class="spec-cell"><div class="spec-cell-label">Điện thoại / Zalo</div><div class="spec-cell-value">${esc(c.phone || '—')}</div></div>
        <div class="spec-cell"><div class="spec-cell-label">Email</div><div class="spec-cell-value">${esc(c.email || '—')}</div></div>
        <div class="spec-cell"><div class="spec-cell-label">Lĩnh vực</div><div class="spec-cell-value">${esc(c.industry || '—')}</div></div>
        <div class="spec-cell"><div class="spec-cell-label">Địa chỉ</div><div class="spec-cell-value">${esc(c.address || '—')}</div></div>
      </div>
      ${habit
        ? `<div class="habit-card">
               <div class="habit-card-title">
                 <span>📊 Thói quen đặt hàng &amp; Cấu hình ưa dùng</span>
                 <button type="button" class="btn btn-primary btn-sm" id="btnCustDetailNewWithHabit">⚡ Tạo phiếu theo thói quen</button>
               </div>
               <div class="habit-metrics">
                 <span>• Tổng đơn: <strong>${habit.totalBriefs} phiếu</strong></span>
                 <span>• Tổng SL: <strong>${habit.totalUnits} bộ/cái</strong></span>
                 <span>• Đặt gần nhất: <strong>${formatDate(habit.lastOrderDate)}</strong></span>
                 ${habit.topEquip ? `<span>• Hay đặt nhất: <strong>${esc(habit.topEquip)}</strong></span>` : ''}
               </div>
               ${favList.length
          ? `<div class="habit-chips">${favList.map((f) => `<span class="habit-chip">${esc(f.label)}: ${esc(f.value)}</span>`).join('')}</div>`
          : ''
        }
             </div>`
        : ''
      }
      ${c.notes ? `<div class="detail-block"><h3>Ghi chú &amp; Thói quen làm việc</h3><div class="description-box">${esc(c.notes)}</div></div>` : ''}
      <div class="detail-block">
        <div class="card-header" style="margin-bottom:10px">
          <h3>Phiếu yêu cầu thiết kế (${custBriefs.length})</h3>
          <button class="btn btn-primary btn-sm" id="btnCustDetailNewBrief">+ Tạo phiếu cho Cty này</button>
        </div>
        <div class="list-stack">
          ${custBriefs.length === 0
        ? '<div class="empty-state">Khách hàng này chưa có phiếu yêu cầu thiết kế nào.</div>'
        : custBriefs
          .map(
            (b) => `
                <div class="mini-row" data-open-brief="${esc(b.id)}">
                  <div>
                    <div class="mini-row-title"><span class="code-pill">${esc(b.code)}</span> ${esc(b.title)} (${esc(b.quantity || '1')} ${esc(b.unit || 'bộ')})</div>
                    <div class="mini-row-meta">CS: ${esc(getSpecVal(b, 'capacity') || '—')} kW • MC: ${esc(getSpecVal(b, 'refrigerant') || '—')} • Ngày: ${formatDate(b.receivedDate)}</div>
                  </div>
                  <span class="badge status-${esc(b.status)}">${esc(STATUS_MAP[b.status] || b.status)}</span>
                </div>`
          )
          .join('')
      }
        </div>
      </div>
      <div class="modal-footer" style="justify-content:space-between">
        <button class="btn btn-danger-outline" id="btnDeleteCustomer">Xóa khách hàng</button>
        <div style="display:flex;gap:8px">
          <button class="btn btn-outline" id="btnEditCustomer">Chỉnh sửa</button>
          <button class="btn btn-primary" data-close="modalCustomerDetail">Đóng</button>
        </div>
      </div>
    `;

    $('#btnEditCustomer').onclick = () => {
      closeModal('modalCustomerDetail');
      openCustomerForm(c);
    };
    $('#btnCustDetailNewBrief').onclick = () => {
      closeModal('modalCustomerDetail');
      openBriefForm(null, c.id);
    };
    const btnHabitNew = $('#btnCustDetailNewWithHabit');
    if (btnHabitNew) {
      btnHabitNew.onclick = async () => {
        closeModal('modalCustomerDetail');
        await openBriefForm(null, c.id);
        applyCustomerHabitToForm(c.id);
      };
    }
    $('#btnDeleteCustomer').onclick = async () => {
      if (custBriefs.length > 0) {
        if (!confirm(`Cty này đang có ${custBriefs.length} phiếu thiết kế. Bạn vẫn muốn xóa khách hàng này?`)) return;
      } else if (!confirm(`Xác nhận xóa khách hàng "${c.company || c.name}"?`)) {
        return;
      }
      await QLKHDB.deleteCustomer(c.id);
      closeModal('modalCustomerDetail');
      await reloadData();
      scheduleCloudPush();
      toast('Đã xóa khách hàng');
    };

    openModal('modalCustomerDetail');
  }

  // ==================== BRIEF FORM & LIVE COMPLETENESS ====================
  function generateBriefCode(dateStr) {
    const dStr = dateStr || new Date().toISOString().slice(0, 10);
    const mDate = String(dStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
    const mmyy = mDate
      ? `${mDate[2]}${mDate[1].slice(2)}`
      : (() => {
        const now = new Date();
        return String(now.getMonth() + 1).padStart(2, '0') + String(now.getFullYear()).slice(2);
      })();

    let maxNum = 0;
    const regex = new RegExp(`^YC-(\\d+)\\/${mmyy}$`);
    for (const b of state.briefs) {
      const m = (b.code || '').match(regex);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    }
    return `YC-${String(maxNum + 1).padStart(2, '0')}/${mmyy}`;
  }

  function requiresRoomSize(equipTitle) {
    const t = String(equipTitle || '').trim().toLowerCase();
    return t.includes('thổi thẳng') || t.includes('thổi nóc');
  }

  function syncRoomSizeRowForEquipType() {
    const title = ($('#briefTitle').value || '').trim();
    if (!title) return;
    const needRoom = requiresRoomSize(title);
    const idx = state.formSpecs.findIndex((s) => s.key === 'room_size');
    if (needRoom && idx === -1) {
      state.formSpecs.push({
        key: 'room_size',
        label: 'Kích thước lọt lòng phòng',
        value: '',
        note: '',
        highlight: false,
        datalist: '',
      });
      renderSpecEditorRows();
      renderOptionalSpecsChips();
      updateFormCompletenessIndicator(false);
    } else if (!needRoom && idx >= 0) {
      state.formSpecs.splice(idx, 1);
      renderSpecEditorRows();
      renderOptionalSpecsChips();
      updateFormCompletenessIndicator(false);
    }
  }

  function readBriefDraftFromForm() {
    const specs = state.formSpecs.map((s) => ({
      ...s,
      label: (s.label || '').trim(),
      value: (s.value || '').trim(),
      qty: (s.qty || '').trim(),
      note: (s.note || '').trim(),
      capColor: s.capColor || 'thiet_ke',
    }));
    const primaryCap = specs.find((s) => isCapacitySpecRow(s));
    const formQty = $('#briefQty').value.trim();
    const resolvedQty = formQty || (primaryCap && primaryCap.qty ? primaryCap.qty : '');
    return {
      templateId: $('#briefTemplate').value || 'dan_lanh_dong_gio',
      customerId: $('#briefCustomerId').value,
      title: $('#briefTitle').value.trim(),
      projectName: $('#briefProjectName').value.trim(),
      designType: primaryCap ? primaryCap.capColor : 'thiet_ke',
      quantity: resolvedQty,
      unit: $('#briefUnit').value.trim(),
      revision: $('#briefRevision').value.trim() || 'Rev. 01',
      receivedDate: $('#briefReceivedDate').value,
      deadline: $('#briefDeadline').value,
      preparedBy: $('#briefPreparedBy').value.trim(),
      status: $('#briefStatus').value,
      priority: $('#briefPriority').value,
      contactInfo: $('#briefContactInfo').value.trim(),
      headerNote: $('#briefHeaderNote').value.trim(),
      cadFolder: $('#briefCadFolder').value.trim(),
      description: $('#briefDescription').value.trim(),
      specs,
    };
  }

  function updateFormCompletenessIndicator(highlightInvalidFields = false) {
    const draft = readBriefDraftFromForm();
    const cust = getCustomer(draft.customerId);
    const v = validateBriefCompleteness(draft, cust);
    const pill = $('#formCompletenessPill');
    pill.textContent = v.isComplete
      ? `✓ Đủ ${v.filledCount}/${v.totalRequired} mục — Sẵn sàng ra phiếu`
      : `Thiếu ${v.missing.length} mục (${v.filledCount}/${v.totalRequired})`;
    pill.className = `completeness-pill ${v.isComplete ? 'ok' : 'missing'}`;

    if (highlightInvalidFields) {
      const requiredFieldChecks = [
        ['#briefCustomerId', Boolean(draft.customerId)],
        ['#briefTitle', Boolean(draft.title)],
        ['#briefQty', Boolean(draft.quantity && Number(draft.quantity.replace(',', '.')) > 0)],
        ['#briefReceivedDate', Boolean(draft.receivedDate)],
        ['#briefDeadline', Boolean(draft.deadline)],
        ['#briefPreparedBy', Boolean(draft.preparedBy)],
      ];
      requiredFieldChecks.forEach(([sel, ok]) => {
        const el = $(sel);
        if (el) el.classList.toggle('field-invalid', !ok);
      });

      $$('#specRowsBody tr').forEach((tr, idx) => {
        const s = state.formSpecs[idx];
        const inpLabel = tr.querySelector('[data-spec-field="label"]');
        const inpVal = tr.querySelector('[data-spec-field="value"]');
        const inpRef = tr.querySelector('[data-spec-refcode]');
        if (inpLabel) inpLabel.classList.toggle('field-invalid', !(s && (s.label || '').trim()));
        if (inpVal) inpVal.classList.toggle('field-invalid', !(s && (s.value || '').trim()));
        if (inpRef && s && isCapacitySpecRow(s) && s.capColor === 'da_co') {
          inpRef.classList.toggle('field-invalid', !(s.refDesignCode || '').trim());
        }
      });

      const alertBox = $('#formValidationAlert');
      if (!v.isComplete) {
        alertBox.style.display = 'block';
        alertBox.innerHTML = `
          <strong>Chưa thể ra phiếu chính thức!</strong> Vui lòng điền đầy đủ các thông tin còn thiếu bên dưới (hoặc bấm <em>Lưu nháp</em> nếu chưa có đủ dữ liệu):
          <ul>${v.missing.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
        `;
      } else {
        alertBox.style.display = 'none';
      }
    }
    return v;
  }

  function applyEquipSuggestionsForTemplate(templateId) {
    const tpl = QLKHDB.PRODUCT_TEMPLATES[templateId] || QLKHDB.PRODUCT_TEMPLATES.dan_lanh_dong_gio;
    const dl = document.getElementById('listEquipTypes');
    if (!dl) return;
    const learned = state.briefs.map((b) => b.title).filter(Boolean);
    const all = Array.from(new Set([...tpl.equipSuggestions, ...learned]));
    dl.innerHTML = all.map((v) => `<option value="${esc(v)}"></option>`).join('');
  }

  async function openBriefForm(brief = null, preselectCustomerId = '', cloneMode = null, preselectProjectName = '') {
    $('#formBrief').reset();
    $('#formValidationAlert').style.display = 'none';
    $$('#formBrief .field-invalid').forEach((el) => el.classList.remove('field-invalid'));

    const isCloning = Boolean(brief && cloneMode);
    const tplId = (brief && brief.templateId) || 'dan_lanh_dong_gio';
    $('#briefTemplate').value = tplId;
    applyEquipSuggestionsForTemplate(tplId);

    $('#briefId').value = brief && !isCloning ? brief.id : '';
    $('#modalBriefTitle').textContent = isCloning
      ? cloneMode === 'da_co'
        ? `Dùng lại mẫu thiết kế (🟢 Màu xanh) — Tạo phiếu mới`
        : `Nhân bản để chỉnh sửa (🟡 Màu vàng) — Tạo phiếu mới`
      : brief
        ? `Chỉnh sửa phiếu ${brief.code}`
        : 'Tạo phiếu yêu cầu thiết kế mới';

    if (isCloning) {
      state.formSpecs = (brief.specs || []).map((s) => {
        const isCap = isCapacitySpecRow(s);
        return {
          ...s,
          highlight: false,
          capColor: isCap ? cloneMode : s.capColor,
        };
      });
      state.formCloneBaseline =
        cloneMode === 'thiet_ke' ? state.formSpecs.map((s) => (s.value || '').trim()) : null;
    } else {
      state.formCloneBaseline = null;
      const baseTpl = QLKHDB.PRODUCT_TEMPLATES[tplId] || QLKHDB.PRODUCT_TEMPLATES.dan_lanh_dong_gio;
      state.formSpecs =
        brief && Array.isArray(brief.specs) && brief.specs.length
          ? brief.specs.map((s) => ({
            ...s,
            capColor: s.capColor || (isCapacitySpecRow(s) ? brief.designType || 'thiet_ke' : undefined),
          }))
          : baseTpl.specs.map((s) => ({ ...s }));
    }

    state.formChecklist = brief && !isCloning && Array.isArray(brief.checklist) ? brief.checklist.map((x) => ({ ...x })) : [];
    state.formDriveLinks =
      brief && !isCloning && Array.isArray(brief.driveLinks)
        ? brief.driveLinks.map((x) => ({ ...x }))
        : [];

    populateCustomerSelects();

    if (isCloning) {
      const today = getTodayDateStr();
      $('#briefCustomerId').value = preselectCustomerId || '';
      $('#briefTitle').value = brief.title || '';
      $('#briefProjectName').value = preselectProjectName || '';
      $('#briefQty').value = '1';
      $('#briefUnit').value = brief.unit || 'bộ';
      $('#briefRevision').value = 'Rev. 01';
      $('#briefReceivedDate').value = today;
      $('#briefDeadline').value = addDaysToDateStr(today, 1);
      $('#briefDeadline').dataset.autoSynced = '1';
      $('#briefPreparedBy').value = state.companyProfile.engineer || brief.preparedBy || '';
      $('#briefStatus').value = 'tiep_nhan';
      $('#briefPriority').value = 'trung_binh';
      $('#briefContactInfo').value = '';
      $('#briefHeaderNote').value = '';
      $('#briefCadFolder').value = cloneMode === 'da_co' ? brief.cadFolder || '' : '';
      $('#briefDescription').value = '';
    } else if (brief) {
      $('#briefCustomerId').value = brief.customerId || '';
      $('#briefTitle').value = brief.title || '';
      $('#briefProjectName').value = brief.projectName || '';
      $('#briefQty').value = brief.quantity || '1';
      $('#briefUnit').value = brief.unit || 'bộ';
      $('#briefRevision').value = brief.revision || 'Rev. 01';
      $('#briefReceivedDate').value = brief.receivedDate || '';
      $('#briefDeadline').value = brief.deadline || (brief.receivedDate ? addDaysToDateStr(brief.receivedDate, 1) : '');
      $('#briefDeadline').dataset.autoSynced = brief.deadline ? '0' : '1';
      $('#briefPreparedBy').value = brief.preparedBy || state.companyProfile.engineer || '';
      $('#briefStatus').value = brief.status || 'tiep_nhan';
      $('#briefPriority').value = brief.priority || 'trung_binh';
      $('#briefContactInfo').value = brief.contactInfo || '';
      $('#briefHeaderNote').value = brief.headerNote || '';
      $('#briefCadFolder').value = brief.cadFolder || '';
      $('#briefDescription').value = brief.description || '';
    } else {
      const today = getTodayDateStr();
      const initTpl = QLKHDB.PRODUCT_TEMPLATES[tplId] || QLKHDB.PRODUCT_TEMPLATES.dan_lanh_dong_gio;
      $('#briefTitle').value = initTpl.defaultTitle || (initTpl.equipSuggestions && initTpl.equipSuggestions[0]) || '';
      $('#briefReceivedDate').value = today;
      $('#briefDeadline').value = addDaysToDateStr(today, 1);
      $('#briefDeadline').dataset.autoSynced = '1';
      $('#briefContactInfo').value = '';
      $('#briefCadFolder').value = '';
      $('#briefQty').value = '1';
      $('#briefUnit').value = 'bộ';
      $('#briefRevision').value = 'Rev. 01';
      $('#briefPreparedBy').value = state.companyProfile.engineer || '';
      if (preselectCustomerId) $('#briefCustomerId').value = preselectCustomerId;
      if (preselectProjectName) $('#briefProjectName').value = preselectProjectName;
    }

    $('#optionalSpecsDrawer').classList.remove('open');
    renderOptionalSpecsChips();
    renderSpecEditorRows();
    renderFormChecklist();
    renderFormDriveLinks();
    updateCustomerHabitBanner();
    updateFormCompletenessIndicator(false);
    openModal('modalBrief');
  }

  function renderOptionalSpecsChips() {
    const wrap = $('#optionalSpecsChips');
    if (!wrap) return;
    const existingLabels = new Set(state.formSpecs.map((s) => (s.label || '').trim().toLowerCase()));
    wrap.innerHTML = state.optionalSpecs
      .map((opt, idx) => {
        const isAdded = existingLabels.has((opt.label || '').trim().toLowerCase());
        return `
          <button type="button" class="opt-spec-chip ${isAdded ? 'added' : ''}" data-pick-opt-spec="${idx}" title="${isAdded ? 'Đã có trong bảng (nhấn để bỏ khỏi bảng)' : 'Nhấn để thêm vào bảng'}">
            <span>${isAdded ? '✓' : '+'} ${esc(opt.label)}</span>
          </button>
        `;
      })
      .join('');
  }

  function isHumiditySpecRow(row) {
    if (!row || row.isGroupHeader) return false;
    if (row.key === 'humidity') return true;
    const lbl = (row.label || '').toLowerCase();
    return lbl.includes('độ ẩm') || lbl.includes('humidity') || lbl.includes('rh');
  }

  function isBufferRoomSpecRow(row) {
    if (!row || row.isGroupHeader) return false;
    if (row.key === 'buffer_room') return true;
    const lbl = (row.label || '').toLowerCase();
    return lbl.includes('phòng đệm') || lbl.includes('phong dem');
  }

  function isAirThrowSpecRow(row) {
    if (!row || row.isGroupHeader) return false;
    if (row.key === 'air_throw') return true;
    const lbl = (row.label || '').toLowerCase();
    return lbl.includes('khoảng thổi') || lbl.includes('thổi xa') || lbl.includes('air throw');
  }

  function isFanSpecRow(row) {
    if (!row || row.isGroupHeader) return false;
    if (row.key === 'fan') return true;
    const lbl = (row.label || '').toLowerCase();
    return lbl === 'quạt' || lbl.startsWith('quạt ') || lbl.includes('hãng quạt');
  }

  function isTubeSpecRow(row) {
    if (!row || row.isGroupHeader) return false;
    if (row.key === 'tube') return true;
    const lbl = (row.label || '').toLowerCase();
    return lbl === 'ống' || lbl.startsWith('ống ') || lbl.includes('ống trao đổi nhiệt');
  }

  function isFinsSpecRow(row) {
    if (!row || row.isGroupHeader) return false;
    if (row.key === 'fins') return true;
    const lbl = (row.label || '').toLowerCase();
    return lbl.includes('cánh tản nhiệt') || lbl.includes('fins') || lbl === 'lá';
  }

  const TUBE_MOLD_OPTIONS = [
    { code: '1', label: '9.6 Đồng 25.4x22', thick: '0.4 mm' },
    { code: '2', label: '12.7 Đồng 31.75x27.5', thick: '0.4 mm' },
    { code: '3', label: '12.7 Đồng 50x25', thick: '0.4 mm' },
    { code: '4', label: '16 Đồng 45x45', thick: '0.48 mm' },
    { code: '5', label: '16 Đồng 50x50', thick: '0.48 mm' },
    { code: '6', label: '16 Inox 45x45', thick: '0.6 mm' },
    { code: '7', label: '16 Inox 50x50', thick: '0.6 mm' },
  ];

  const FINS_COIL_GROUPS = {
    d96: {
      tab: 'Ø9.6',
      title: 'Khuôn Ø9.6 (khổ 145mm)',
      rows: [
        { mat: 'Nhôm cuộn', spec: '0.12 × 145', type: 'Mạ màu' },
        { mat: 'Đồng cuộn', spec: '0.17 × 145', type: 'Đồng' },
      ],
    },
    d127_old: {
      tab: 'Ø12.7 cũ',
      title: 'Khuôn Ø12.7 cũ (khổ 175–180mm)',
      rows: [
        { mat: 'Nhôm cuộn', spec: '0.15 × 180', type: 'Nhôm thường' },
        { mat: 'Nhôm cuộn', spec: '0.20 × 180', type: 'Nhôm thường' },
        { mat: 'Nhôm cuộn', spec: '0.15 × 180', type: 'Nhôm Magie (5052-0)' },
        { mat: 'Nhôm cuộn', spec: '0.15 × 175', type: 'Epoxy' },
        { mat: 'Đồng cuộn', spec: '0.15 × 180', type: 'Đồng' },
      ],
    },
    d127_new: {
      tab: 'Ø12.7 mới',
      title: 'Khuôn Ø12.7 mới (khổ 220–225mm)',
      rows: [
        { mat: 'Nhôm cuộn', spec: '0.15 × 220', type: 'Nhôm Magie (5052-0)' },
        { mat: 'Nhôm cuộn', spec: '0.20 × 220', type: 'Nhôm Magie (5052-0)' },
        { mat: 'Nhôm cuộn', spec: '0.18 × 225', type: 'Epoxy' },
      ],
    },
    d16_45: {
      tab: 'Ø16 (45×45)',
      title: 'Khuôn Ø16 tim 45×45 (khổ 190–195mm)',
      rows: [
        { mat: 'Nhôm cuộn', spec: '0.25 × 195', type: 'Nhôm thường' },
        { mat: 'Nhôm cuộn', spec: '0.30 × 195', type: 'Nhôm thường' },
        { mat: 'Nhôm cuộn', spec: '0.20 × 195', type: 'Nhôm Magie (5052-0)' },
        { mat: 'Nhôm cuộn', spec: '0.25 × 195', type: 'Nhôm Magie (5052-0)' },
        { mat: 'Nhôm cuộn', spec: '0.30 × 195', type: 'Nhôm Magie (5052-0)' },
        { mat: 'Nhôm cuộn', spec: '0.20 × 190', type: 'Epoxy' },
        { mat: 'Nhôm cuộn', spec: '0.25 × 195', type: 'Vàng (Gold Fin)' },
        { mat: 'Inox cuộn', spec: '0.14 × 190', type: 'Inox dệt' },
        { mat: 'Inox cuộn', spec: '0.20 × 190', type: 'Inox dệt' },
      ],
    },
    d16_50: {
      tab: 'Ø16 (50×50)',
      title: 'Khuôn Ø16 tim 50×50 (khổ 215–220mm)',
      rows: [
        { mat: 'Nhôm cuộn', spec: '0.28 × 215', type: 'Nhôm thường' },
        { mat: 'Nhôm cuộn', spec: '0.33 × 215', type: 'Nhôm thường' },
        { mat: 'Nhôm cuộn', spec: '0.28 × 220', type: 'Nhôm thường (8011-0)' },
        { mat: 'Nhôm cuộn', spec: '0.33 × 220', type: 'Nhôm thường (8011-0)' },
        { mat: 'Nhôm cuộn', spec: '0.28 × 215', type: 'Nhôm Magie (5052-0)' },
        { mat: 'Nhôm cuộn', spec: '0.33 × 215', type: 'Nhôm Magie (5052-0)' },
        { mat: 'Nhôm cuộn', spec: '0.20 × 215', type: 'Epoxy' },
        { mat: 'Nhôm cuộn', spec: '0.28 × 215', type: 'Epoxy' },
      ],
    },
  };

  function detectFinsGroupForRow(rowIdx) {
    let start = 0;
    for (let i = rowIdx - 1; i >= 0; i--) {
      if (state.formSpecs[i] && state.formSpecs[i].isGroupHeader) {
        start = i + 1;
        break;
      }
    }
    let end = state.formSpecs.length;
    for (let i = rowIdx + 1; i < state.formSpecs.length; i++) {
      if (state.formSpecs[i] && state.formSpecs[i].isGroupHeader) {
        end = i;
        break;
      }
    }
    for (let i = start; i < end; i++) {
      const r = state.formSpecs[i];
      if (!r || !isTubeSpecRow(r)) continue;
      const v = (r.value || '').toLowerCase();
      if (v.includes('9.6')) return 'd96';
      if (v.includes('12.7')) return v.includes('50x25') ? 'd127_new' : 'd127_old';
      if (v.includes('50x50') || v.includes('50×50')) return 'd16_50';
      if (v.includes('45x45') || v.includes('45×45')) return 'd16_45';
      if (v.includes('16')) return 'd16_45';
    }
    return 'd16_45';
  }

  function buildFinsCoilTableBodyHtml(groupKey) {
    const grp = FINS_COIL_GROUPS[groupKey] || FINS_COIL_GROUPS.d16_45;
    return grp.rows
      .map(
        (r) =>
          `<tr><td><strong>${esc(r.mat)}</strong></td><td style="text-align:center;font-family:Consolas,monospace;font-weight:700">${esc(r.spec)}</td><td>${esc(r.type)}</td></tr>`
      )
      .join('');
  }

  const FAN_PA_LEVELS = {
    za: [0, 20, 40, 60, 80, 100, 120, 150, 180],
    tq: [0, 20, 40, 60, 80, 100, 120, 150, 180],
    kruger: [80, 120, 150, 180, 200, 250],
  };

  const FAN_CATALOG_DATA = {
    za: [
      {
        size: 'Ø400 (ZA)',
        shortName: 'Ziehl-Abegg Ø400',
        model: 'FN040-VDK.0F.V7P2',
        meta: 'D/Y: 0.26/0.18kW • 0.5/0.29A • 1340/1020rpm • 73/67dB',
        dNote: '0.26kW - 0.5A - 1340rpm - 73dB',
        yNote: '0.18kW - 0.29A - 1020rpm - 67dB',
        delta: { 0: '4,400', 20: '4,200', 40: '3,900', 60: '3,600' },
        star: { 0: '3,600', 20: '3,300', 40: '2,700', 60: '2,400' },
      },
      {
        size: 'Ø450 (ZA)',
        shortName: 'Ziehl-Abegg Ø450',
        model: 'FN045-VDK.2F.V7P2',
        meta: 'D/Y: 0.35/0.22kW • 0.64/0.35A • 1280/970rpm • 70/62dB',
        dNote: '0.35kW - 0.64A - 1280rpm - 70dB',
        yNote: '0.22kW - 0.35A - 970rpm - 62dB',
        delta: { 0: '5,400', 20: '5,200', 40: '4,800', 60: '4,400' },
        star: { 0: '4,300', 20: '3,800', 40: '3,500', 60: '3,200' },
      },
      {
        size: 'Ø500 (ZA)',
        shortName: 'Ziehl-Abegg Ø500 (FB050)',
        model: 'FB050-VDK.4I.V4S',
        meta: 'D/Y: 0.79/0.50kW • 1.45/0.87A • 1280/890rpm • 81/73dB',
        dNote: '0.79kW - 1.45A - 1280rpm - 81dB',
        yNote: '0.50kW - 0.87A - 890rpm - 73dB',
        delta: { 0: '8,200', 20: '7,800', 40: '7,500', 60: '7,200', 80: '6,500' },
        star: { 0: '6,000', 20: '5,400', 40: '4,500', 60: '3,800' },
      },
      {
        size: 'Ø500 (ZA)',
        shortName: 'Ziehl-Abegg Ø500 (FN050)',
        model: 'FN050-VDK.4I.V7P1',
        meta: 'D/Y: 0.77/0.49kW • 1.7/0.84A • 1300/1025rpm • 78/72dB',
        dNote: '0.77kW - 1.7A - 1300rpm - 78dB',
        yNote: '0.49kW - 0.84A - 1025rpm - 72dB',
        delta: { 0: '8,000', 20: '7,800', 40: '7,500', 60: '7,200', 80: '6,900', 100: '6,500' },
        star: { 0: '6,600', 20: '6,200', 40: '5,900', 60: '5,400', 80: '4,800' },
      },
      {
        size: 'Ø560 (ZA)',
        shortName: 'Ziehl-Abegg Ø560',
        model: 'FN056-VDK.4M.V7P2',
        meta: 'D/Y: 1.05/0.58kW • 2.2/1.1A • 1280/910rpm • 78/72dB',
        dNote: '1.05kW - 2.2A - 1280rpm - 78dB',
        yNote: '0.58kW - 1.1A - 910rpm - 72dB',
        delta: { 0: '10,300', 20: '10,000', 40: '9,700', 60: '9,400', 80: '9,000', 100: '8,500', 120: '8,000', 150: '7,000' },
        star: { 0: '8,000', 20: '7,500', 40: '7,000', 60: '6,000' },
      },
      {
        size: 'Ø630 (ZA)',
        shortName: 'Ziehl-Abegg Ø630',
        model: 'FN063-VDK.6N.V7P7',
        meta: 'D/Y: 2.7/1.75kW • 5.0/3.0A • 1330/1040rpm • 86/79dB',
        dNote: '2.7kW - 5.0A - 1330rpm - 86dB',
        yNote: '1.75kW - 3.0A - 1040rpm - 79dB',
        delta: { 0: '17,700', 20: '17,200', 40: '17,000', 60: '16,500', 80: '16,200', 100: '15,900', 120: '15,500', 150: '14,800', 180: '14,000' },
        star: { 0: '14,200', 20: '13,800', 40: '13,300', 60: '12,900', 80: '12,100', 100: '11,500', 120: '10,500' },
      },
    ],
    tq: [
      {
        size: 'Ø300 (TQ)',
        shortName: 'TQ/Maer Ø300 (1P 220V)',
        model: 'YDWF68L35P4-360N-300PA S',
        isSinglePhase: true,
        meta: 'Cánh nhựa-lồng inox • 85W • 0.39A • 1320rpm • 57dB',
        singleNote: '⚠ Điện 1P 220V/50Hz • 85W - 0.39A - 57dB',
        single: { 0: '1,700', 20: '1,400', 40: '780', 60: '650 (50Pa)' },
      },
      {
        size: 'Ø350 (TQ)',
        shortName: 'TQ/Maer Ø350 (1P 220V)',
        model: 'YDWF74L34P4-422N-350PA S',
        isSinglePhase: true,
        meta: 'Cánh nhựa-lồng inox • 0.162kW • 0.67A • 1329rpm • 62dB',
        singleNote: '⚠ Điện 1P 220V/50Hz • 0.162kW - 0.67A - 62dB',
        single: { 0: '2,890', 20: '2,700', 40: '2,400', 60: '2,100' },
      },
      {
        size: 'Ø400 (TQ)',
        shortName: 'TQ/Maer Ø400',
        model: 'YSWF74L60P4-470N-400S',
        meta: 'Cánh inox-lồng inox • D/Y: 0.227/0.175kW • 0.52/0.3A • 1382/1111rpm • 68/65dB',
        dNote: '0.227kW - 0.52A - 68dB (cánh inox)',
        yNote: '0.175kW - 0.3A - 65dB (cánh inox)',
        delta: { 0: '4,000', 20: '3,800', 40: '3,500', 60: '3,200', 80: '2,700' },
        star: { 0: '3,800', 20: '3,400', 40: '2,700', 60: '2,400', 80: '1,200' },
      },
      {
        size: 'Ø450 (TQ)',
        shortName: 'TQ/Maer Ø450',
        model: 'YSWF74L60P4-522N-450S',
        meta: 'Cánh inox-lồng inox • D/Y: 0.267/0.197kW • 0.59/0.33A • 1372/1090rpm • 60/60dB',
        dNote: '0.267kW - 0.59A - 60dB (cánh inox)',
        yNote: '0.197kW - 0.33A - 60dB (cánh inox)',
        delta: { 0: '4,800', 20: '4,500', 40: '4,200', 60: '3,900', 80: '3,500' },
        star: { 0: '4,200', 20: '3,700', 40: '3,500', 60: '3,200', 80: '2,500' },
      },
      {
        size: 'Ø500 (TQ)',
        shortName: 'TQ/Maer Ø500',
        model: 'YSWF102L50P4-570N-500S',
        meta: 'Cánh inox-lồng inox • D/Y: 0.645/0.511kW • 1.37/0.84A • 1393/1192rpm • 73/68dB',
        dNote: '0.645kW - 1.37A - 73dB (cánh inox)',
        yNote: '0.511kW - 0.84A - 68dB (cánh inox)',
        delta: { 0: '8,000', 20: '7,700', 40: '7,500', 60: '7,100', 80: '6,700', 100: '6,500', 120: '6,000' },
        star: { 0: '7,300', 20: '6,700', 40: '6,300', 60: '5,800', 80: '5,300', 100: '4,700', 120: '3,800' },
      },
      {
        size: 'Ø550 (TQ)',
        shortName: 'TQ/Maer Ø550',
        model: 'YSWF102L50P4-625N-550S',
        meta: 'Cánh inox-lồng inox • D/Y: 0.67/0.507kW • 1.27/0.82A • 1377/1105rpm • 74/71dB',
        dNote: '0.67kW - 1.27A - 74dB (cánh inox)',
        yNote: '0.507kW - 0.82A - 71dB (cánh inox)',
        delta: { 0: '8,500', 20: '8,400', 40: '8,000', 60: '7,700', 80: '7,200', 100: '6,900', 120: '6,400', 150: '5,500' },
        star: { 0: '7,500', 20: '7,100', 40: '6,600', 60: '5,900', 80: '5,100', 100: '4,400', 120: '3,200' },
      },
      {
        size: 'Ø600 (TQ)',
        shortName: 'TQ/Maer Ø600',
        model: 'YSWF102L60P4-675N-600S',
        meta: 'Cánh inox-lồng inox • D/Y: 0.825/0.603kW • 1.56/0.98A • 1365/1125rpm • 75/74dB',
        dNote: '0.825kW - 1.56A - 75dB (cánh inox)',
        yNote: '0.603kW - 0.98A - 74dB (cánh inox)',
        delta: { 0: '10,400', 20: '10,100', 40: '9,800', 60: '9,500', 80: '9,000', 100: '8,600', 120: '8,100', 150: '7,200' },
        star: { 0: '9,100', 20: '8,600', 40: '8,000', 60: '7,500', 80: '6,800', 100: '5,800', 120: '4,300' },
      },
      {
        size: 'Ø630 (TQ)',
        shortName: 'TQ/Maer Ø630',
        model: 'YSWF127L65P4-753N-630S',
        meta: 'Cánh inox-lồng inox • D/Y: 1.646/1.425kW • 3.3/2.25A • 1392/1215rpm • 78/75dB',
        dNote: '1.646kW - 3.3A - 78dB (cánh inox)',
        yNote: '1.425kW - 2.25A - 75dB (cánh inox)',
        delta: { 0: '15,000', 20: '14,800', 40: '14,300', 60: '14,000', 80: '13,500', 100: '13,000', 120: '12,500', 150: '11,700', 180: '10,500' },
        star: { 0: '14,200', 20: '13,800', 40: '13,100', 60: '12,800', 80: '12,000', 100: '11,500', 120: '10,800', 150: '9,300' },
      },
    ],
    kruger: [
      {
        size: 'Ø630 (Kruger) - 2.2kW',
        shortName: 'Kruger Ø630 (2.2kW)',
        model: 'TDA630-12AA-5-5/30',
        meta: '2.2kW • 5A • 94dB • 55kg • L630 × H750mm',
        singleNote: '2.2kW - 5A - 94dB - 55kg - L630xH750',
        single: { 80: '15,800', 120: '14,500', 150: '13,200', 180: '10,000' },
      },
      {
        size: 'Ø710 (Kruger) - 3kW',
        shortName: 'Kruger Ø710 (3kW)',
        model: 'TDA710-12AA-7-7/26',
        meta: '3kW • 6.8A • 97dB • 80kg • L720 × H840mm',
        singleNote: '3kW - 6.8A - 97dB - 80kg - L720xH840',
        single: { 80: '22,400', 120: '21,500', 150: '20,800', 180: '20,000', 200: '19,500' },
      },
      {
        size: 'Ø710 (Kruger) - 4kW',
        shortName: 'Kruger Ø710 (4kW)',
        model: 'TDA710-12AA-7-7/30',
        meta: '4kW • 98dB • L720 × H840mm',
        singleNote: '4kW - 98dB - L720xH840',
        single: { 80: '25,000', 120: '24,000', 150: '23,400', 180: '22,600', 200: '22,000' },
      },
      {
        size: 'Ø800 (Kruger) - 5.5kW',
        shortName: 'Kruger Ø800 (5.5kW)',
        model: 'TDA800-12AA-7-7/28',
        meta: '5.5kW • 11A • 101dB • 110kg • L800 × H930mm',
        singleNote: '5.5kW - 11A - 101dB - 110kg - L800xH930',
        single: { 80: '34,000', 120: '33,200', 150: '32,000', 180: '31,500', 200: '31,000', 250: '28,500' },
      },
    ],
  };

  function detectFanCatalogBrand(val) {
    const low = String(val || '').toLowerCase();
    if (low.includes('kruger') || low.includes('tda')) return 'kruger';
    if (low.includes('maer') || low.includes('tq') || low.includes('yswf') || low.includes('ydwf')) return 'tq';
    return 'za';
  }

  function buildFanCatalogListHtml(idx, brand, pa) {
    const items = FAN_CATALOG_DATA[brand] || FAN_CATALOG_DATA.za;
    return items
      .map((f) => {
        let buttonsHtml = '';
        if (f.single) {
          const flow = f.single[pa];
          if (flow) {
            const pickVal = f.shortName;
            const pickNote = `${f.model} | ${pa}Pa: ${flow} m³/h | ${f.singleNote}`;
            buttonsHtml = `<button type="button" class="fan-pick-btn" data-pick-fan="${idx}" data-fan-val="${esc(pickVal)}" data-fan-note="${esc(pickNote)}"><span>${f.isSinglePhase ? '1P 220V' : `${pa} Pa`}</span><strong>${esc(flow)} m³/h</strong></button>`;
          } else {
            buttonsHtml = `<div class="fan-pick-empty">Không đạt cột áp ${pa} Pa</div>`;
          }
        } else {
          const dFlow = f.delta ? f.delta[pa] : '';
          const yFlow = f.star ? f.star[pa] : '';
          const parts = [];
          if (dFlow) {
            const dVal = `${f.shortName} - Δ (Nhanh)`;
            const dNote = `${f.model} | Δ ${pa}Pa: ${dFlow} m³/h | ${f.dNote}`;
            parts.push(
              `<button type="button" class="fan-pick-btn" data-pick-fan="${idx}" data-fan-val="${esc(dVal)}" data-fan-note="${esc(dNote)}"><span>Δ Nhanh</span><strong>${esc(dFlow)} m³/h</strong></button>`
            );
          }
          if (yFlow) {
            const yVal = `${f.shortName} - Y (Chậm)`;
            const yNote = `${f.model} | Y ${pa}Pa: ${yFlow} m³/h | ${f.yNote}`;
            parts.push(
              `<button type="button" class="fan-pick-btn slow" data-pick-fan="${idx}" data-fan-val="${esc(yVal)}" data-fan-note="${esc(yNote)}"><span>Y Chậm</span><strong>${esc(yFlow)} m³/h</strong></button>`
            );
          }
          buttonsHtml = parts.length ? parts.join('') : `<div class="fan-pick-empty">Không đạt cột áp ${pa} Pa</div>`;
        }

        return `
          <div class="fan-card-item">
            <div class="fan-card-top">
              <span class="fan-card-name">${esc(f.size)}${f.isSinglePhase ? '<span class="fan-badge-1p">⚡ 1P 220V</span>' : ''}</span>
              <span class="fan-card-model">${esc(f.model)}</span>
            </div>
            <div class="fan-card-meta">${esc(f.meta)}</div>
            <div class="fan-pick-row">${buttonsHtml}</div>
          </div>`;
      })
      .join('');
  }

  function buildFanPaBarHtml(idx, brand, activePa) {
    const levels = FAN_PA_LEVELS[brand] || FAN_PA_LEVELS.za;
    return (
      `<span class="fan-pa-label">Cột áp:</span>` +
      levels
        .map(
          (p) =>
            `<button type="button" class="fan-pa-btn ${p === activePa ? 'active' : ''}" data-fan-pa="${idx}" data-pa-val="${p}">${p} Pa</button>`
        )
        .join('')
    );
  }

  const AIR_THROW_TABLES = {
    maer: [
      { fan: 'M350', tua: '', noDhg: '8', withDhg: '12' },
      { fan: 'M400', tua: 'Chậm', noDhg: '12', withDhg: '15' },
      { fan: 'M400', tua: 'Nhanh', noDhg: '15', withDhg: '18' },
      { fan: 'M450', tua: 'Chậm', noDhg: '12', withDhg: '18' },
      { fan: 'M450', tua: 'Nhanh', noDhg: '18', withDhg: '23' },
      { fan: 'M500', tua: 'Chậm', noDhg: '25', withDhg: '27' },
      { fan: 'M500', tua: 'Nhanh', noDhg: '26', withDhg: '29' },
      { fan: 'M550', tua: 'Chậm', noDhg: '', withDhg: '' },
      { fan: 'M550', tua: 'Nhanh', noDhg: '', withDhg: '' },
      { fan: 'M600', tua: 'Chậm', noDhg: '25', noDhgRed: true, withDhg: '29', withDhgRed: true },
      { fan: 'M600', tua: 'Nhanh', noDhg: '27', noDhgRed: true, withDhg: '31', withDhgRed: true },
      { fan: 'M630', tua: 'Chậm', noDhg: '', withDhg: '' },
      { fan: 'M630', tua: 'Nhanh', noDhg: '30', withDhg: '40' },
    ],
    ziehl: [
      { fan: 'Z400', tua: 'Chậm', noDhg: '10', withDhg: '15' },
      { fan: 'Z400', tua: 'Nhanh', noDhg: '13', withDhg: '19' },
      { fan: 'Z450', tua: 'Chậm', noDhg: '13', withDhg: '18', withDhgRed: true },
      { fan: 'Z450', tua: 'Nhanh', noDhg: '', withDhg: '23' },
      { fan: 'Z500', tua: 'Chậm', noDhg: '21', withDhg: '25' },
      { fan: 'Z500', tua: 'Nhanh', noDhg: '25', withDhg: '30' },
      { fan: 'Z560', tua: 'Chậm', noDhg: '25', withDhg: '29' },
      { fan: 'Z560', tua: 'Nhanh', noDhg: '27', withDhg: '31' },
      { fan: 'Z630', tua: 'Chậm', noDhg: '30', noDhgRed: true, withDhg: '35-40', withDhgRed: true },
      { fan: 'Z630', tua: 'Nhanh', noDhg: '35-40', noDhgRed: true, withDhg: '50' },
    ],
  };

  function getFanBrandForRow(rowIdx) {
    let start = 0;
    for (let i = rowIdx - 1; i >= 0; i--) {
      if (state.formSpecs[i] && state.formSpecs[i].isGroupHeader) {
        start = i + 1;
        break;
      }
    }
    let end = state.formSpecs.length;
    for (let i = rowIdx + 1; i < state.formSpecs.length; i++) {
      if (state.formSpecs[i] && state.formSpecs[i].isGroupHeader) {
        end = i;
        break;
      }
    }
    for (let i = start; i < end; i++) {
      const r = state.formSpecs[i];
      if (!r || r.isGroupHeader) continue;
      const lbl = (r.label || '').toLowerCase();
      if (r.key === 'fan' || lbl.includes('quạt') || lbl.includes('fan')) {
        const val = (r.value || '').toLowerCase();
        if (val.includes('ziehl') || val.includes('z4') || val.includes('z5') || val.includes('z6')) return 'ziehl';
        if (val.includes('maer') || val.includes('m3') || val.includes('m4') || val.includes('m5') || val.includes('m6')) return 'maer';
      }
    }
    return 'maer';
  }

  function airThrowCellMatchesTarget(cellVal, targetNum) {
    if (!cellVal || !targetNum || Number.isNaN(targetNum) || targetNum <= 0) return false;
    const nums = (String(cellVal).match(/\d+(?:[.,]\d+)?/g) || []).map((n) => parseFloat(n.replace(',', '.')));
    if (nums.length === 0) return false;
    const maxV = Math.max(...nums);
    const minV = Math.min(...nums);
    return targetNum >= minV - 1 && targetNum <= maxV + 2;
  }

  function buildAirThrowTableBodyHtml(idx, brand, targetNum) {
    const rows = AIR_THROW_TABLES[brand] || AIR_THROW_TABLES.maer;
    return rows
      .map((r) => {
        const noMatch = airThrowCellMatchesTarget(r.noDhg, targetNum);
        const withMatch = airThrowCellMatchesTarget(r.withDhg, targetNum);
        const noNote = `${r.fan}${r.tua ? ' tua ' + r.tua.toLowerCase() : ''} - Không ĐHG`;
        const withNote = `${r.fan}${r.tua ? ' tua ' + r.tua.toLowerCase() : ''} - Có ĐHG`;
        const noTd = r.noDhg
          ? `<td class="air-pick-cell ${r.noDhgRed ? 'air-val-red' : ''} ${noMatch ? 'air-match' : ''}" data-pick-air="${idx}" data-air-val="${esc(r.noDhg)} m" data-air-note="${esc(noNote)}" title="Chọn ${esc(r.noDhg)} m (${esc(noNote)})">${esc(r.noDhg)}</td>`
          : `<td style="color:var(--text-light)">—</td>`;
        const withTd = r.withDhg
          ? `<td class="air-pick-cell ${r.withDhgRed ? 'air-val-red' : ''} ${withMatch ? 'air-match' : ''}" data-pick-air="${idx}" data-air-val="${esc(r.withDhg)} m" data-air-note="${esc(withNote)}" title="Chọn ${esc(r.withDhg)} m (${esc(withNote)})">${esc(r.withDhg)}</td>`
          : `<td style="color:var(--text-light)">—</td>`;
        return `<tr><td class="air-fan-col">${esc(r.fan)}</td><td class="air-tua-col">${esc(r.tua || '—')}</td>${noTd}${withTd}</tr>`;
      })
      .join('');
  }

  function isTempSpecRow(row) {
    if (!row || row.isGroupHeader) return false;
    if (row.key === 'temp') return true;
    const lbl = (row.label || '').toLowerCase();
    return (
      lbl.includes('te / t') ||
      lbl.includes('t room') ||
      lbl.includes('nhiệt độ') ||
      lbl.includes('tin') ||
      lbl.includes('tout') ||
      lbl.includes('t in') ||
      lbl.includes('t out') ||
      lbl.includes('t vào') ||
      lbl.includes('t ra')
    );
  }

  function isWaterMediumVal(val) {
    const low = String(val || '').trim().toLowerCase();
    if (!low) return false;
    if (/(glycol|brine|nước muối|muối|cồn|alcohol|chống đông|antifreeze|\bpg\b|\beg\b)/i.test(low)) {
      return false;
    }
    return /(nước|nuoc|water|chilled|\bchw\b|h2o)/i.test(low);
  }

  function extractTempsFromStr(val) {
    const str = String(val || '').trim();
    if (!str) return [];
    const matches = str.match(/[+-]?\d+(?:[.,]\d+)?/g) || [];
    return matches
      .map((m) => parseFloat(m.replace(',', '.')))
      .filter((n) => Number.isFinite(n));
  }

  function getWaterGlycolWarnings(specs, fallbackTitle = '') {
    const list = Array.isArray(specs) ? specs : [];
    const sections = [];
    let current = { name: (fallbackTitle || '').trim() || 'Thiết bị', rows: [] };
    list.forEach((s, idx) => {
      if (s && s.isGroupHeader) {
        if (current.rows.length > 0) sections.push(current);
        current = { name: (s.label || '').trim() || 'Nhóm sản phẩm', rows: [] };
      } else if (s) {
        current.rows.push({ row: s, idx });
      }
    });
    if (current.rows.length > 0) sections.push(current);

    const warnings = [];
    const multiSection = sections.length > 1;
    sections.forEach((sec) => {
      const refEntry = sec.rows.find(({ row }) => isRefrigerantSpecRow(row) && isWaterMediumVal(row.value));
      if (!refEntry) return;
      const tempEntries = sec.rows.filter(({ row }) => isTempSpecRow(row) && (row.value || '').trim());
      tempEntries.forEach(({ row: tRow, idx: tIdx }) => {
        const temps = extractTempsFromStr(tRow.value);
        const lowTemps = temps.filter((t) => t < 4);
        if (lowTemps.length > 0) {
          warnings.push({
            groupName: multiSection ? sec.name : '',
            refRowIdx: refEntry.idx,
            tempRowIdx: tIdx,
            medium: (refEntry.row.value || '').trim(),
            tempLabel: (tRow.label || 'Nhiệt độ Tin/Tout').trim(),
            tempValue: (tRow.value || '').trim(),
            minTemp: Math.min(...lowTemps),
          });
        }
      });
    });
    return warnings;
  }

  function buildWaterGlycolWarningHtml(warnings) {
    if (!warnings || warnings.length === 0) return '';
    const itemsHtml = warnings
      .map(
        (w) =>
          `<li>${w.groupName ? `<strong>${esc(w.groupName)}</strong> — ` : ''}Môi chất <strong>${esc(w.medium)}</strong>, <strong>${esc(w.tempLabel)}</strong> = <strong>${esc(w.tempValue)}</strong> (có giá trị <strong>${w.minTemp}°C &lt; 4°C</strong>).</li>`
      )
      .join('');
    return `
      <div class="water-glycol-alert-title">
        <span>⚠️ Cảnh báo nhiệt độ nước &lt; 4°C — Kiểm tra pha Glycol!</span>
      </div>
      <div>Phát hiện chạy <strong>Nước / Nước lạnh</strong> với nhiệt độ <strong>Tin/Tout dưới 4°C</strong> (nguy cơ đóng băng dàn). Vui lòng <strong>hỏi lại khách hàng có pha Glycol (hoặc chất chống đông) không</strong> trước khi chốt thiết kế:</div>
      <ul>${itemsHtml}</ul>
    `;
  }

  function refreshWaterGlycolWarning() {
    const box = $('#waterGlycolAlert');
    const titleVal = ($('#briefTitle') ? $('#briefTitle').value : '').trim();
    const warnings = getWaterGlycolWarnings(state.formSpecs, titleVal);

    $$('#specRowsBody input.field-water-warn').forEach((inp) => {
      inp.classList.remove('field-water-warn');
      inp.removeAttribute('title');
    });

    warnings.forEach((w) => {
      const refInp = document.querySelector(
        `#specRowsBody input[data-spec-field="value"][data-spec-idx="${w.refRowIdx}"]`
      );
      if (refInp) {
        refInp.classList.add('field-water-warn');
        refInp.title = `⚠️ Nhiệt độ ${w.tempLabel} = ${w.tempValue} (< 4°C) — Hỏi lại khách hàng có pha Glycol không!`;
      }
    });

    if (!box) return;
    if (warnings.length === 0) {
      box.style.display = 'none';
      box.innerHTML = '';
    } else {
      box.innerHTML = buildWaterGlycolWarningHtml(warnings);
      box.style.display = 'block';
    }
  }

  function extractTrFromTempStr(val, label = '') {
    const str = String(val || '').trim();
    if (!str) return null;
    // Match explicit "Tr = -20" or "T room: +5"
    const mExplicit = str.match(/(?:tr|t\s*room)\s*[:=]?\s*([+-]?\d+(?:[.,]\d+)?)/i);
    if (mExplicit) return parseFloat(mExplicit[1].replace(',', '.'));
    // Match "Te / Tr" format (take the number right after '/')
    const slashIdx = str.indexOf('/');
    if (slashIdx >= 0) {
      const afterSlash = str.slice(slashIdx + 1);
      const mAfter = afterSlash.match(/([+-]?\d+(?:[.,]\d+)?)/);
      if (mAfter) return parseFloat(mAfter[1].replace(',', '.'));
    }
    // Standalone "T room (°C)" row (e.g. FCU) -> parse single number directly
    const lbl = String(label || '').toLowerCase();
    if ((lbl.includes('t room') || lbl.includes('troom')) && !lbl.includes('te')) {
      const mSingle = str.match(/([+-]?\d+(?:[.,]\d+)?)/);
      if (mSingle) return parseFloat(mSingle[1].replace(',', '.'));
    }
    return null;
  }

  function suggestHumidityByTr(tr) {
    if (tr === null || Number.isNaN(tr)) return '';
    if (tr > 10) return '80%';
    if (tr > 0) return '85%';
    if (tr >= -10) return '90%';
    return '95%';
  }

  function getRecommendedHumidityForRow(humIdx) {
    // Search within the same product group (between nearest group headers)
    let start = 0;
    for (let i = humIdx - 1; i >= 0; i--) {
      if (state.formSpecs[i] && state.formSpecs[i].isGroupHeader) {
        start = i + 1;
        break;
      }
    }
    let end = state.formSpecs.length;
    for (let i = humIdx + 1; i < state.formSpecs.length; i++) {
      if (state.formSpecs[i] && state.formSpecs[i].isGroupHeader) {
        end = i;
        break;
      }
    }
    for (let i = start; i < end; i++) {
      if (isTempSpecRow(state.formSpecs[i])) {
        const tr = extractTrFromTempStr(state.formSpecs[i].value, state.formSpecs[i].label);
        if (tr !== null) return suggestHumidityByTr(tr);
      }
    }
    return '';
  }

  function refreshHumidityHints() {
    $$('#specRowsBody [data-humidity-hint-idx]').forEach((bar) => {
      const idx = Number(bar.dataset.humidityHintIdx);
      const rec = getRecommendedHumidityForRow(idx);
      bar.querySelectorAll('[data-pick-humidity]').forEach((btn) => {
        btn.classList.toggle('recommended', Boolean(rec && btn.dataset.humVal === rec));
      });
    });
  }

  function renderSpecEditorRows() {
    const tbody = $('#specRowsBody');
    const total = state.formSpecs.length;
    const headerQty = ($('#briefQty') ? $('#briefQty').value : '').trim();
    tbody.innerHTML = state.formSpecs
      .map((row, idx) => {
        if (row.isGroupHeader) {
          const isMissing = !(row.label || '').trim();
          return `
      <tr class="${isMissing ? 'row-missing' : 'row-group-header'}" data-spec-row-idx="${idx}">
        <td colspan="2">
          <div class="spec-label-cell">
            <span class="spec-drag-handle" title="Cầm kéo để đổi vị trí hàng">⋮⋮</span>
            <input type="text" value="${esc(row.label)}" list="listEquipTypes" data-spec-field="label" data-spec-idx="${idx}" placeholder="Tên loại sản phẩm mới (VD: Dàn lạnh, FCU, Đông gió...)..." />
          </div>
        </td>
        <td>
          <input type="text" value="${esc(row.qty || '')}" list="listUnits" data-spec-field="qty" data-spec-idx="${idx}" placeholder="ĐVT" style="text-align:center;font-weight:700" />
        </td>
        <td>
          <input type="text" value="${esc(row.note || '')}" list="dl_spec_notes" data-spec-field="note" data-spec-idx="${idx}" placeholder="Ghi chú nhóm SP..." />
        </td>
        <td style="text-align:center;white-space:nowrap">
          <button type="button" class="row-move-btn" data-move-spec-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="Đưa lên">↑</button>
          <button type="button" class="row-move-btn" data-move-spec-down="${idx}" ${idx === total - 1 ? 'disabled' : ''} title="Đưa xuống">↓</button>
          <button type="button" class="row-move-btn row-copy-btn" data-copy-spec-group="${idx}" title="Copy cả nhóm sản phẩm này"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>
          <button type="button" class="icon-btn" style="width:24px;height:24px;font-size:17px" data-remove-spec-row="${idx}" title="Xóa dòng">&times;</button>
        </td>
      </tr>`;
        }
        const isCap = isCapacitySpecRow(row);
        const capCol = getRowCapColor(row);
        const isMissing = !(row.label || '').trim() || !(row.value || '').trim();
        const rowCls = isMissing
          ? 'row-missing'
          : isCap
            ? `row-cap-${capCol}`
            : row.highlight
              ? 'row-highlight'
              : '';
        const isHum = isHumiditySpecRow(row);
        const isBuf = !isHum && isBufferRoomSpecRow(row);
        const isAir = !isHum && !isBuf && isAirThrowSpecRow(row);
        const isFan = !isHum && !isBuf && !isAir && isFanSpecRow(row);
        const isTube = !isHum && !isBuf && !isAir && !isFan && isTubeSpecRow(row);
        const isFins = !isHum && !isBuf && !isAir && !isFan && !isTube && isFinsSpecRow(row);
        const recHum = isHum ? getRecommendedHumidityForRow(idx) : '';
        const valListId = isHum ? 'listHumidity' : isBuf ? 'listBufferRoom' : isFan ? 'listFans' : isTube ? 'listTubes' : isFins ? 'listFins' : row.datalist || specSlug(row.label);
        const rowQtyVal = row.qty !== undefined && row.qty !== '' ? row.qty : isCap ? headerQty : '';
        const airDefaultBrand = isAir ? getFanBrandForRow(idx) : 'maer';
        const airTargetNum = isAir ? parsePositiveNumber(row.value) : 0;
        const fanDefaultBrand = isFan ? detectFanCatalogBrand(row.value) : 'za';
        const fanDefaultPa = fanDefaultBrand === 'kruger' ? 150 : 40;
        const finsDefaultGroup = isFins ? detectFinsGroupForRow(idx) : 'd16_45';
        const valCellHtml = isHum
          ? `<div class="hum-input-wrap">
              <input type="text" value="${esc(row.value)}" list="${esc(valListId)}" data-spec-field="value" data-spec-idx="${idx}" placeholder="${esc(row.placeholder || 'Nhập giá trị...')}" />
              <button type="button" class="hum-info-btn" data-toggle-hum-info="${idx}" title="Xem bảng gợi ý độ ẩm theo nhiệt độ phòng (Tr)">i</button>
              <div class="hum-popover" data-humidity-hint-idx="${idx}">
                <div class="hum-popover-title">
                  <span>Gợi ý Độ ẩm theo T room (Tr)</span>
                  <span style="font-size:10.5px;font-weight:500;color:var(--text-muted)">Nhấn để chọn</span>
                </div>
                <table class="hum-popover-table">
                  <thead>
                    <tr><th>Nhiệt độ phòng (Tr)</th><th style="text-align:right">Độ ẩm</th></tr>
                  </thead>
                  <tbody>
                    <tr class="${recHum === '80%' ? 'recommended' : ''}" data-pick-humidity="${idx}" data-hum-val="80%"><td>Tr &gt; +10°C</td><td style="text-align:right"><strong>80%</strong></td></tr>
                    <tr class="${recHum === '85%' ? 'recommended' : ''}" data-pick-humidity="${idx}" data-hum-val="85%"><td>0°C &lt; Tr ≤ +10°C</td><td style="text-align:right"><strong>85%</strong></td></tr>
                    <tr class="${recHum === '90%' ? 'recommended' : ''}" data-pick-humidity="${idx}" data-hum-val="90%"><td>-10°C ≤ Tr ≤ 0°C</td><td style="text-align:right"><strong>90%</strong></td></tr>
                    <tr class="${recHum === '95%' ? 'recommended' : ''}" data-pick-humidity="${idx}" data-hum-val="95%"><td>Tr &lt; -10°C</td><td style="text-align:right"><strong>95%</strong></td></tr>
                  </tbody>
                </table>
              </div>
            </div>`
          : isBuf
            ? `<div class="hum-input-wrap">
                <input type="text" value="${esc(row.value)}" list="${esc(valListId)}" data-spec-field="value" data-spec-idx="${idx}" placeholder="${esc(row.placeholder || 'Có / Không')}" />
                <button type="button" class="hum-info-btn" data-toggle-buf-info="${idx}" title="Xem gợi ý thiết kế theo Phòng đệm">i</button>
                <div class="hum-popover" data-buf-hint-idx="${idx}">
                  <div class="hum-popover-title">
                    <span>Gợi ý thiết kế Phòng đệm</span>
                    <span style="font-size:10.5px;font-weight:500;color:var(--text-muted)">Nhấn để chọn</span>
                  </div>
                  <table class="hum-popover-table">
                    <thead>
                      <tr><th>Phòng đệm</th><th style="text-align:right">Gợi ý thiết kế</th></tr>
                    </thead>
                    <tbody>
                      <tr class="recommended" data-pick-buf="${idx}" data-buf-val="Không" data-buf-note="Thiết kế khe lá thưa"><td><strong>Không</strong></td><td style="text-align:right"><strong>Thiết kế khe lá thưa</strong></td></tr>
                      <tr data-pick-buf="${idx}" data-buf-val="Có" data-buf-note=""><td><strong>Có</strong></td><td style="text-align:right">Khe lá tiêu chuẩn</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>`
            : isAir
              ? `<div class="hum-input-wrap">
                  <input type="text" value="${esc(row.value)}" list="${esc(valListId)}" data-spec-field="value" data-spec-idx="${idx}" placeholder="${esc(row.placeholder || 'VD: 25 m')}" />
                  <button type="button" class="hum-info-btn" data-toggle-air-info="${idx}" title="Xem bảng gợi ý Khoảng thổi xa theo quạt Maer / Ziehl-Abegg">i</button>
                  <div class="hum-popover air-throw-popover" data-air-hint-idx="${idx}">
                    <div class="hum-popover-title">
                      <span>Bảng Khoảng thổi xa (m)</span>
                      <span style="font-size:10.5px;font-weight:500;color:var(--text-muted)">Nhấn ô số để chọn</span>
                    </div>
                    <div class="air-tabs">
                      <button type="button" class="air-tab-btn ${airDefaultBrand === 'maer' ? 'active' : ''}" data-air-tab="${idx}" data-air-brand="maer">Quạt Maer (M)</button>
                      <button type="button" class="air-tab-btn ${airDefaultBrand === 'ziehl' ? 'active' : ''}" data-air-tab="${idx}" data-air-brand="ziehl">Ziehl-Abegg (Z)</button>
                    </div>
                    <div class="air-table-scroll">
                      <table class="air-throw-table">
                        <thead>
                          <tr>
                            <th>Quạt</th>
                            <th>Tua</th>
                            <th>Không ĐHG</th>
                            <th>Có ĐHG</th>
                          </tr>
                        </thead>
                        <tbody data-air-tbody="${idx}">${buildAirThrowTableBodyHtml(idx, airDefaultBrand, airTargetNum)}</tbody>
                      </table>
                    </div>
                    <div class="air-throw-note">
                      <strong>Lưu ý:</strong> Tốc độ gió tại điểm đo là <strong>0.8–1.0 m/s</strong> và gió cuộn từng đợt không liên tục.<br/>
                      <span style="opacity:0.9">ĐHG = Định hướng gió • Số <span style="color:#dc2626;font-weight:700">màu đỏ</span> là giá trị tham khảo.</span>
                    </div>
                  </div>
                </div>`
              : isFan
                ? `<div class="hum-input-wrap">
                    <input type="text" value="${esc(row.value)}" list="${esc(valListId)}" data-spec-field="value" data-spec-idx="${idx}" placeholder="${esc(row.placeholder || 'Maer / Ziehl-Abegg / Kruger...')}" />
                    <button type="button" class="hum-info-btn" data-toggle-fan-info="${idx}" title="Tra bảng lưu lượng quạt theo cột áp (ZA / TQ-Maer / Kruger)">i</button>
                    <div class="hum-popover fan-catalog-popover" data-fan-hint-idx="${idx}" data-fan-brand="${fanDefaultBrand}" data-fan-pa="${fanDefaultPa}">
                      <div class="hum-popover-title">
                        <span>Bảng tra Quạt theo Cột áp (Pa)</span>
                        <span style="font-size:10.5px;font-weight:500;color:var(--text-muted)">Nhấn để chọn</span>
                      </div>
                      <div class="fan-brand-tabs">
                        <button type="button" class="air-tab-btn ${fanDefaultBrand === 'za' ? 'active' : ''}" data-fan-tab="${idx}" data-fan-brand="za">Ziehl-Abegg (ZA)</button>
                        <button type="button" class="air-tab-btn ${fanDefaultBrand === 'tq' ? 'active' : ''}" data-fan-tab="${idx}" data-fan-brand="tq">TQ / Maer</button>
                        <button type="button" class="air-tab-btn ${fanDefaultBrand === 'kruger' ? 'active' : ''}" data-fan-tab="${idx}" data-fan-brand="kruger">Kruger</button>
                      </div>
                      <div class="fan-pa-bar" data-fan-pa-bar="${idx}">${buildFanPaBarHtml(idx, fanDefaultBrand, fanDefaultPa)}</div>
                      <div class="fan-list-scroll" data-fan-list="${idx}">${buildFanCatalogListHtml(idx, fanDefaultBrand, fanDefaultPa)}</div>
                      <div class="air-throw-note">
                        <strong>Δ</strong> = Tua NHANH • <strong>Y</strong> = Tua CHẬM (độ ồn thấp, hợp FCU/phòng chế biến).<br/>
                        <strong>⚠ Lưu ý:</strong> Quạt <strong>Ø300 &amp; Ø350 (TQ)</strong> dùng điện <strong>1 pha 220V/50Hz</strong>. Quạt <strong>Kruger</strong> độ ồn cao (94–101 dB), chuyên Đông gió cột áp 80–250 Pa.
                      </div>
                    </div>
                  </div>`
                : isTube
                  ? `<div class="hum-input-wrap">
                      <input type="text" value="${esc(row.value)}" list="${esc(valListId)}" data-spec-field="value" data-spec-idx="${idx}" placeholder="${esc(row.placeholder || 'VD: 16 Inox 45x45 / Inox 304...')}" />
                      <button type="button" class="hum-info-btn" data-toggle-tube-info="${idx}" title="Tham khảo 7 loại khuôn ống &amp; độ dày tiêu chuẩn">i</button>
                      <div class="hum-popover ref-readonly-popover" style="width:330px" data-tube-hint-idx="${idx}">
                        <div class="hum-popover-title">
                          <span>Khuôn ống &amp; Độ dày tiêu chuẩn</span>
                          <span style="font-size:10.5px;font-weight:500;color:var(--text-muted)">Tham khảo</span>
                        </div>
                        <table class="hum-popover-table ref-readonly-table">
                          <thead>
                            <tr><th style="width:52px;text-align:center">Khuôn</th><th>Cấu hình ống &amp; tim lỗ</th><th style="text-align:right">Độ dày</th></tr>
                          </thead>
                          <tbody>
                            ${TUBE_MOLD_OPTIONS.map(
                              (m) =>
                                `<tr><td style="text-align:center;font-weight:800;color:var(--primary)">${esc(m.code)}</td><td><strong>${esc(m.label)}</strong></td><td style="text-align:right;font-weight:700;color:#0f766e">${esc(m.thick)}</td></tr>`
                            ).join('')}
                          </tbody>
                        </table>
                      </div>
                    </div>`
                  : isFins
                    ? `<div class="hum-input-wrap">
                        <input type="text" value="${esc(row.value)}" list="${esc(valListId)}" data-spec-field="value" data-spec-idx="${idx}" placeholder="${esc(row.placeholder || 'Nhôm / Epoxy / Inox 304...')}" />
                        <button type="button" class="hum-info-btn" data-toggle-fins-info="${idx}" title="Tham khảo quy cách Nhôm / Đồng / Inox cuộn theo khuôn ống">i</button>
                        <div class="hum-popover fins-ref-popover ref-readonly-popover" data-fins-hint-idx="${idx}">
                          <div class="hum-popover-title">
                            <span>Tham khảo Nhôm / Đồng / Inox cuộn</span>
                            <span style="font-size:10.5px;font-weight:500;color:var(--text-muted)">Tham khảo</span>
                          </div>
                          <div class="fins-group-tabs">
                            ${Object.entries(FINS_COIL_GROUPS)
                              .map(
                                ([gk, g]) =>
                                  `<button type="button" class="fins-tab-btn ${gk === finsDefaultGroup ? 'active' : ''}" data-fins-tab="${idx}" data-fins-group="${gk}">${esc(g.tab)}</button>`
                              )
                              .join('')}
                          </div>
                          <div class="air-table-scroll">
                            <table class="hum-popover-table ref-readonly-table">
                              <thead>
                                <tr><th>Vật tư</th><th style="text-align:center">Dày × Khổ (mm)</th><th>Loại</th></tr>
                              </thead>
                              <tbody data-fins-tbody="${idx}">${buildFinsCoilTableBodyHtml(finsDefaultGroup)}</tbody>
                            </table>
                          </div>
                          <div class="air-throw-note">
                            <strong>5052-0</strong> = Nhôm Magie • <strong>8011-0</strong> = Nhôm thường.<br/>
                            Inox cuộn chỉ có khổ <strong>190mm</strong> (Ø16 45×45) • Đồng cuộn có khổ <strong>145mm</strong> (Ø9.6) &amp; <strong>180mm</strong> (Ø12.7).
                          </div>
                        </div>
                      </div>`
                    : `<input type="text" value="${esc(row.value)}" list="${esc(valListId)}" data-spec-field="value" data-spec-idx="${idx}" placeholder="${esc(row.placeholder || 'Nhập giá trị...')}" />`;
        return `
      <tr class="${rowCls}" data-spec-row-idx="${idx}">
        <td>
          <div class="spec-label-cell">
            <span class="spec-drag-handle" title="Cầm kéo để đổi vị trí hàng">⋮⋮</span>
            <input type="text" value="${esc(row.label)}" list="dl_spec_labels" data-spec-field="label" data-spec-idx="${idx}" placeholder="Tên thông số..." />
          </div>
        </td>
        <td>
          ${valCellHtml}
        </td>
        <td>
          <input type="text" value="${esc(rowQtyVal)}" data-spec-field="qty" data-spec-idx="${idx}" placeholder="${isCap ? 'SL' : ''}" style="text-align:center;font-weight:700" />
        </td>
        <td>
          <input type="text" value="${esc(row.note || '')}" list="dl_spec_notes" data-spec-field="note" data-spec-idx="${idx}" placeholder="Ghi chú riêng (tùy chọn)..." />
        </td>
        <td style="text-align:center;white-space:nowrap">
          <button type="button" class="row-move-btn" data-move-spec-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="Đưa lên">↑</button>
          <button type="button" class="row-move-btn" data-move-spec-down="${idx}" ${idx === total - 1 ? 'disabled' : ''} title="Đưa xuống">↓</button>
          <button type="button" class="row-move-btn row-copy-btn" data-copy-spec-row="${idx}" title="Copy / nhân bản dòng này"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>
          ${isCap
            ? `<select class="cap-color-select" data-spec-capcolor="${idx}" title="Chọn màu hàng công suất">
                   <option value="thiet_ke" ${capCol === 'thiet_ke' ? 'selected' : ''}>🟡 Vàng</option>
                   <option value="da_co" ${capCol === 'da_co' ? 'selected' : ''}>🟢 Xanh</option>
                   <option value="dac_biet" ${capCol === 'dac_biet' ? 'selected' : ''}>🔴 Đỏ</option>
                 </select>`
            : `<input type="checkbox" ${row.highlight ? 'checked' : ''} data-spec-highlight="${idx}" title="Tô màu nâu nhạt để lưu ý dòng này" style="width:auto;cursor:pointer;vertical-align:middle;margin:0 4px" />`
          }
          <button type="button" class="icon-btn" style="width:24px;height:24px;font-size:17px" data-remove-spec-row="${idx}" title="Xóa dòng">&times;</button>
        </td>
      </tr>`;
      })
      .join('');
    refreshWaterGlycolWarning();
  }

  function renderFormChecklist() {
    const ul = $('#formChecklistItems');
    if (state.formChecklist.length === 0) {
      ul.innerHTML = '<li style="font-size:12px;color:var(--text-light);padding:4px">Chưa có đầu mục kiểm tra.</li>';
      return;
    }
    ul.innerHTML = state.formChecklist
      .map(
        (item, idx) => `
      <li class="checklist-item ${item.done ? 'done' : ''}">
        <input type="checkbox" ${item.done ? 'checked' : ''} data-toggle-form-check="${idx}" />
        <span>${esc(item.text)}</span>
        <button type="button" class="icon-btn" style="width:24px;height:24px;font-size:16px" data-remove-form-check="${idx}" title="Xóa">&times;</button>
      </li>`
      )
      .join('');
  }

  function normalizeDriveUrl(rawUrl) {
    const u = (rawUrl || '').trim();
    if (!u) return '';
    if (/^https?:\/\//i.test(u)) return u;
    return 'https://' + u;
  }

  function renderFormDriveLinks() {
    const ul = $('#formDriveLinksList');
    if (!ul) return;
    if (state.formDriveLinks.length === 0) {
      ul.innerHTML = '<li style="font-size:12px;color:var(--text-light);padding:4px">Chưa có link tài liệu nào. Nhập tên tài liệu và dán link Google Drive rồi bấm <strong>+ Thêm link</strong>.</li>';
      return;
    }
    ul.innerHTML = state.formDriveLinks
      .map(
        (item, idx) => `
      <li class="drive-link-item">
        <div class="drive-link-main">
          <span class="drive-link-name">📄 ${esc(item.name)}</span>
          <a class="drive-link-url" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.url)}</a>
        </div>
        <div class="drive-link-actions">
          <a class="btn btn-outline btn-sm" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">Mở ↗</a>
          <button type="button" class="icon-btn" style="width:26px;height:26px;font-size:17px" data-remove-drive-link="${idx}" title="Xóa link">&times;</button>
        </div>
      </li>`
      )
      .join('');
  }

  async function saveBriefRecord() {
    const draft = readBriefDraftFromForm();
    if (!draft.customerId || !draft.title) {
      updateFormCompletenessIndicator(true);
      toast('Vui lòng chọn Cty/Khách hàng và nhập Tên thiết bị trước khi lưu!', 'error');
      return;
    }

    // If user typed a link in the inputs and forgot to click "+ Thêm link", auto-include it
    const pendingDocName = ($('#newDriveDocName') ? $('#newDriveDocName').value : '').trim();
    const pendingDocUrl = normalizeDriveUrl($('#newDriveDocUrl') ? $('#newDriveDocUrl').value : '');
    if (pendingDocUrl) {
      state.formDriveLinks.push({
        name: pendingDocName || 'Tài liệu Google Drive',
        url: pendingDocUrl,
      });
    }

    const v = validateBriefCompleteness(draft, getCustomer(draft.customerId));
    const id = $('#briefId').value;
    const existing = id ? state.briefs.find((b) => b.id === id) : null;
    const briefId = id || QLKHDB.uid('brief');

    const record = {
      id: briefId,
      code: existing ? existing.code : generateBriefCode(draft.receivedDate),
      ...draft,
      checklist: state.formChecklist,
      driveLinks: state.formDriveLinks,
      logs: existing && Array.isArray(existing.logs) ? existing.logs : [],
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await QLKHDB.saveBrief(record);

    closeModal('modalBrief');
    await reloadData();
    scheduleCloudPush();
    toast(
      v.isComplete
        ? `Đã lưu phiếu ${record.code} — Đủ thông tin để xuất PDF / Excel / Ảnh!`
        : `Đã lưu phiếu ${record.code} (còn thiếu ${v.missing.length} mục — đã đánh dấu đỏ mờ)`,
      v.isComplete ? 'success' : ''
    );

    openBriefDetail(briefId);
  }

  // ==================== MODERN REFERENCE-STYLE SPECIFICATION SHEET ====================
  function formatUnitLabel(unit) {
    const u = (unit || 'Bộ').trim();
    if (!u) return 'Bộ';
    return u.charAt(0).toUpperCase() + u.slice(1);
  }

  function buildConfirmationDocumentHtml(b) {
    const c = getCustomer(b.customerId) || {};
    const specs = b.specs || [];

    const rowsHtml = specs
      .map((s) => {
        if (s.isGroupHeader) {
          const hasRight = Boolean((s.qty || '').trim() || (s.note || '').trim());
          const groupRow = !hasRight
            ? `<tr class="doc-row-group"><td colspan="4">${esc(s.label || 'Loại sản phẩm')}</td></tr>`
            : `
            <tr class="doc-row-group">
              <td colspan="2">${esc(s.label || 'Loại sản phẩm')}</td>
              <td class="ref-spec-q" style="font-size:13px">${(s.qty || '').trim() ? esc(formatUnitLabel(s.qty)) : ''}</td>
              <td class="ref-spec-n" style="font-weight:600;color:#334155">${esc(s.note || '')}</td>
            </tr>
          `;
          const subHeaderRow = `
            <tr class="ref-modern-colhead">
              <th colspan="2">Thông số</th>
              <th class="ref-col-qty">Số lượng</th>
              <th>Lưu ý</th>
            </tr>
          `;
          return groupRow + subHeaderRow;
        }
        const isCap = isCapacitySpecRow(s);
        const capCol = getRowCapColor(s, b.designType);
        const isMissing = !(s.label || '').trim() || !(s.value || '').trim();
        const trCls = isMissing
          ? 'doc-row-missing'
          : isCap
            ? `doc-row-cap-${capCol}`
            : s.highlight
              ? 'doc-row-highlight'
              : '';
        return `
          <tr class="${trCls}">
            <td class="ref-spec-k">- ${esc(s.label || 'Chưa đặt tên thông số')}</td>
            <td class="ref-spec-v">${(s.value || '').trim()
            ? esc(s.value)
            : '<span class="doc-missing-tag">Chưa có thông tin</span>'
          }</td>
            <td class="ref-spec-q">${(s.qty || '').trim() ? esc(s.qty) : isCap ? esc(b.quantity || '—') : ''}</td>
            <td class="ref-spec-n">${esc(s.note || '')}</td>
          </tr>
        `;
      })
      .join('');

    const firstIsGroup = specs.length > 0 && Boolean(specs[0].isGroupHeader);

    return `
      <div class="confirm-doc">
        <div class="ref-modern-top">
          <div class="ref-modern-top-row">
            <div class="ref-modern-top-cell ref-top-customer">
              <span class="ref-modern-cty-label">Khách hàng:</span>
              <span class="ref-modern-cty-name" style="text-align:left">${esc(c.company || '—')}</span>
            </div>
            ${(b.projectName || '').trim()
        ? `<div class="ref-modern-top-cell ref-top-project">
                     <span class="ref-modern-cty-label">Dự án:</span>
                     <span class="ref-top-project-val">${esc(b.projectName)}</span>
                   </div>`
        : ''
      }
            <div class="ref-modern-top-cell ref-top-contact">
              <span class="ref-modern-cty-label">Liên hệ:</span>
              <input type="text" class="ref-inline-contact" list="dl_brief_contact" data-inline-contact="${esc(b.id)}" value="${esc(b.contactInfo || '')}" placeholder="Nhập thông tin..." />
            </div>
            <div class="ref-modern-top-cell ref-top-code">${esc(b.code)}</div>
          </div>
        </div>

        <table class="ref-modern-table">
          <colgroup>
            <col style="width:31%" />
            <col style="width:32%" />
            <col style="width:70px" />
            <col />
          </colgroup>
          <thead>
            <tr class="ref-modern-equip">
              <td colspan="3">
                <span>${esc(b.title)}</span>
              </td>
              <td style="text-align:right;font-size:12.5px">
                <div>📅 ${formatDate(b.receivedDate)}</div>
                ${b.headerNote ? `<div style="font-weight:500;font-size:11.5px;opacity:0.9;margin-top:2px">${esc(b.headerNote)}</div>` : ''}
              </td>
            </tr>
            ${
              firstIsGroup
                ? ''
                : `<tr class="ref-modern-colhead">
              <th colspan="2">Thông số</th>
              <th class="ref-col-qty">Số lượng</th>
              <th>Lưu ý</th>
            </tr>`
            }
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
        ${b.description ? `<div class="ref-modern-footer"><div><strong>Ghi chú:</strong> ${esc(b.description)}</div></div>` : ''}
      </div>
    `;
  }

  function autoFitSpecificationWidth(rootEl) {
    const doc = rootEl ? rootEl.querySelector('.confirm-doc') : null;
    if (!doc) return false;
    doc.classList.remove('doc-wide');
    const cells = doc.querySelectorAll('.ref-modern-table tbody td');
    let needsWider = false;
    for (const cell of cells) {
      const style = window.getComputedStyle(cell);
      const lineHeight = parseFloat(style.lineHeight) || 18.5;
      const padV = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      const contentH = cell.getBoundingClientRect().height - padV;
      if (contentH > lineHeight * 1.55 || cell.scrollWidth > cell.clientWidth + 1) {
        needsWider = true;
        break;
      }
    }
    if (needsWider) {
      doc.classList.add('doc-wide');
    }
    return needsWider;
  }

  // ==================== PURE CANVAS PNG GENERATOR FOR ZALO (MỤC 2) ====================
  function wrapCanvasLines(ctx, text, maxWidth) {
    const rawLines = String(text || '').split('\n');
    const out = [];
    for (const raw of rawLines) {
      if (!raw) {
        out.push('');
        continue;
      }
      const words = raw.split(/\s+/);
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && line) {
          out.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      if (line) out.push(line);
    }
    return out.length ? out : [''];
  }

  function renderBriefToPngBlob(b) {
    return new Promise((resolve, reject) => {
      const c = getCustomer(b.customerId) || {};
      const specs = b.specs || [];
      const isWide = Boolean($('#briefDetailBody .confirm-doc.doc-wide')) ||
        specs.some((s) => (s.label || '').length > 26 || (s.value || '').length > 26 || (s.note || '').length > 24);

      const dpr = 2;
      const pad = 16;
      const W = isWide ? 820 : 680;
      const col3W = 68;
      const remW = W - col3W;
      const col1W = Math.round(remW * 0.35);
      const col2W = Math.round(remW * 0.36);
      const col4W = remW - col1W - col2W;
      const fontBase = '13px "Segoe UI", Arial, sans-serif';
      const fontBold = '700 13px "Segoe UI", Arial, sans-serif';
      const lineH = 18;

      const measureCanvas = document.createElement('canvas');
      const mctx = measureCanvas.getContext('2d');

      // Measure spec row heights
      const measuredRows = specs.map((s) => {
        if (s.isGroupHeader) {
          mctx.font = '800 14px "Segoe UI", Arial, sans-serif';
          const lLines = wrapCanvasLines(mctx, s.label || 'Loại sản phẩm', col1W + col2W - 20);
          mctx.font = fontBase;
          const nLines = wrapCanvasLines(mctx, s.note || '', col4W - 20);
          const maxLines = Math.max(lLines.length, nLines.length, 1);
          const groupH = Math.max(34, maxLines * lineH + 14);
          return { s, lLines, vLines: [], nLines, groupH, h: groupH + 28 };
        }
        mctx.font = fontBold;
        const lLines = wrapCanvasLines(mctx, `- ${s.label || ''}`, col1W - 20);
        const vLines = wrapCanvasLines(mctx, s.value || 'Chưa có thông tin', col2W - 20);
        mctx.font = fontBase;
        const nLines = wrapCanvasLines(mctx, s.note || '', col4W - 20);
        const maxLines = Math.max(lLines.length, vLines.length, nLines.length, 1);
        const h = Math.max(32, maxLines * lineH + 14);
        return { s, lLines, vLines, nLines, h };
      });

      const firstIsGroup = specs.length > 0 && Boolean(specs[0].isGroupHeader);
      const topH = 38;
      const equipH = 40;
      const colHeadH = firstIsGroup ? 0 : 30;
      mctx.font = fontBase;
      const descLines = b.description ? wrapCanvasLines(mctx, `Ghi chú: ${b.description}`, W - 28) : [];
      const footerH = descLines.length ? descLines.length * 17 + 16 : 0;
      const totalTableH = topH + equipH + colHeadH + measuredRows.reduce((a, r) => a + r.h, 0) + footerH;

      const canvas = document.createElement('canvas');
      canvas.width = (W + pad * 2) * dpr;
      canvas.height = (totalTableH + pad * 2) * dpr;
      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);

      // Outer white background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W + pad * 2, totalTableH + pad * 2);

      const x0 = pad;
      let y = pad;

      // 1. Top bar (Khách hàng | Dự án | Liên hệ | Mã YC)
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x0, y, W, topH);
      ctx.textBaseline = 'middle';
      let curX = x0 + 12;

      ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = '#475569';
      ctx.fillText('Khách hàng:', curX, y + topH / 2);
      curX += ctx.measureText('Khách hàng: ').width;

      ctx.font = '800 15px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = '#0f172a';
      const compTxt = c.company || '—';
      ctx.fillText(compTxt, curX, y + topH / 2);
      curX += ctx.measureText(compTxt).width + 14;

      if ((b.projectName || '').trim()) {
        ctx.strokeStyle = 'rgba(148,163,184,0.45)';
        ctx.beginPath(); ctx.moveTo(curX - 7, y); ctx.lineTo(curX - 7, y + topH); ctx.stroke();
        ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
        ctx.fillStyle = '#475569';
        ctx.fillText('Dự án:', curX, y + topH / 2);
        curX += ctx.measureText('Dự án: ').width;
        ctx.fillStyle = '#1e293b';
        const projTxt = b.projectName.length > 26 ? b.projectName.slice(0, 25) + '…' : b.projectName;
        ctx.fillText(projTxt, curX, y + topH / 2);
        curX += ctx.measureText(projTxt).width + 14;
      }

      if ((b.contactInfo || '').trim()) {
        ctx.strokeStyle = 'rgba(148,163,184,0.45)';
        ctx.beginPath(); ctx.moveTo(curX - 7, y); ctx.lineTo(curX - 7, y + topH); ctx.stroke();
        ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
        ctx.fillStyle = '#475569';
        ctx.fillText('Liên hệ:', curX, y + topH / 2);
        curX += ctx.measureText('Liên hệ: ').width;
        ctx.fillStyle = '#0f172a';
        ctx.fillText(b.contactInfo, curX, y + topH / 2);
      }

      // Code right aligned
      ctx.font = '700 12px Consolas, monospace';
      const codeW = ctx.measureText(b.code).width + 20;
      ctx.fillStyle = 'rgba(29, 78, 216, 0.06)';
      ctx.fillRect(x0 + W - codeW, y, codeW, topH);
      ctx.strokeStyle = 'rgba(148,163,184,0.45)';
      ctx.beginPath(); ctx.moveTo(x0 + W - codeW, y); ctx.lineTo(x0 + W - codeW, y + topH); ctx.stroke();
      ctx.fillStyle = '#1d4ed8';
      ctx.textAlign = 'right';
      ctx.fillText(b.code, x0 + W - 10, y + topH / 2);
      ctx.textAlign = 'left';

      y += topH;
      ctx.strokeStyle = '#cbd5e1';
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + W, y); ctx.stroke();

      // 2. Equipment row (white bg, black bold text, spans cols 1-3; date in col 4)
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x0, y, W, equipH);
      ctx.font = '800 15px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(b.title || '', x0 + 12, y + equipH / 2);

      // Divider before Date (col 4)
      ctx.strokeStyle = 'rgba(148,163,184,0.4)';
      ctx.beginPath();
      ctx.moveTo(x0 + col1W + col2W + col3W, y); ctx.lineTo(x0 + col1W + col2W + col3W, y + equipH);
      ctx.stroke();

      // Date in col 4
      ctx.textAlign = 'right';
      ctx.font = '700 12.5px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = '#334155';
      ctx.fillText(formatDate(b.receivedDate), x0 + W - 12, y + equipH / 2);
      ctx.textAlign = 'left';

      y += equipH;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + W, y); ctx.stroke();
      ctx.lineWidth = 1;

      // 3. Column Header (SPECIFICATION | SỐ LƯỢNG | NOTE) — hidden when first spec row is a group header
      if (colHeadH > 0) {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(x0, y, W, colHeadH);
        ctx.font = '700 11.5px "Segoe UI", Arial, sans-serif';
        ctx.fillStyle = '#475569';
        ctx.textAlign = 'center';
        ctx.fillText('THÔNG SỐ', x0 + (col1W + col2W) / 2, y + colHeadH / 2);
        ctx.fillText('SỐ LƯỢNG', x0 + col1W + col2W + col3W / 2, y + colHeadH / 2);
        ctx.fillText('LƯU Ý', x0 + col1W + col2W + col3W + col4W / 2, y + colHeadH / 2);
        ctx.strokeStyle = 'rgba(148,163,184,0.4)';
        ctx.beginPath();
        ctx.moveTo(x0 + col1W + col2W, y); ctx.lineTo(x0 + col1W + col2W, y + colHeadH);
        ctx.moveTo(x0 + col1W + col2W + col3W, y); ctx.lineTo(x0 + col1W + col2W + col3W, y + colHeadH);
        ctx.stroke();
        ctx.textAlign = 'left';

        y += colHeadH;
        ctx.strokeStyle = '#cbd5e1';
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + W, y); ctx.stroke();
      }

      // 4. Spec Rows
      measuredRows.forEach((r, idx) => {
        const s = r.s;
        if (s.isGroupHeader) {
          const gh = r.groupH || 34;
          const sh = r.h - gh;
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(x0, y, W, gh);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x0, y); ctx.lineTo(x0 + W, y);
          ctx.moveTo(x0, y + gh); ctx.lineTo(x0 + W, y + gh);
          ctx.stroke();
          ctx.lineWidth = 1;

          const hasRight = Boolean((s.qty || '').trim() || (s.note || '').trim());
          if (hasRight) {
            ctx.strokeStyle = 'rgba(148,163,184,0.45)';
            ctx.beginPath();
            ctx.moveTo(x0 + col1W + col2W, y); ctx.lineTo(x0 + col1W + col2W, y + gh);
            ctx.moveTo(x0 + col1W + col2W + col3W, y); ctx.lineTo(x0 + col1W + col2W + col3W, y + gh);
            ctx.stroke();
          }
          ctx.font = '800 14px "Segoe UI", Arial, sans-serif';
          ctx.fillStyle = '#0f172a';
          ctx.textAlign = 'left';
          ctx.fillText(s.label || 'Loại sản phẩm', x0 + 12, y + gh / 2);
          if ((s.qty || '').trim()) {
            ctx.textAlign = 'center';
            ctx.font = '700 13px "Segoe UI", Arial, sans-serif';
            ctx.fillText(formatUnitLabel(s.qty), x0 + col1W + col2W + col3W / 2, y + gh / 2);
          }
          if ((s.note || '').trim()) {
            ctx.textAlign = 'left';
            ctx.font = fontBase;
            ctx.fillStyle = '#334155';
            ctx.fillText(s.note, x0 + col1W + col2W + col3W + 10, y + gh / 2);
          }
          ctx.textAlign = 'left';
          y += gh;

          // Sub-header row: SPECIFICATION | SỐ LƯỢNG | NOTE
          ctx.fillStyle = '#f1f5f9';
          ctx.fillRect(x0, y, W, sh);
          ctx.font = '700 11.5px "Segoe UI", Arial, sans-serif';
          ctx.fillStyle = '#475569';
          ctx.textAlign = 'center';
          ctx.fillText('THÔNG SỐ', x0 + (col1W + col2W) / 2, y + sh / 2);
          ctx.fillText('SỐ LƯỢNG', x0 + col1W + col2W + col3W / 2, y + sh / 2);
          ctx.fillText('LƯU Ý', x0 + col1W + col2W + col3W + col4W / 2, y + sh / 2);
          ctx.strokeStyle = 'rgba(148,163,184,0.4)';
          ctx.beginPath();
          ctx.moveTo(x0 + col1W + col2W, y); ctx.lineTo(x0 + col1W + col2W, y + sh);
          ctx.moveTo(x0 + col1W + col2W + col3W, y); ctx.lineTo(x0 + col1W + col2W + col3W, y + sh);
          ctx.stroke();
          ctx.strokeStyle = '#cbd5e1';
          ctx.beginPath(); ctx.moveTo(x0, y + sh); ctx.lineTo(x0 + W, y + sh); ctx.stroke();
          ctx.textAlign = 'left';
          y += sh;
          return;
        }
        const isCap = isCapacitySpecRow(s);
        const capCol = getRowCapColor(s, b.designType);
        const dtInfo = getDesignTypeInfo(capCol);
        const isMissing = !(s.label || '').trim() || !(s.value || '').trim();

        let bg = idx % 2 === 1 ? '#f1f5f9' : '#ffffff';
        let fg = '#0f172a';
        let leftBar = null;

        if (isMissing) {
          bg = '#fee2e2';
          fg = '#991b1b';
          leftBar = '#ef4444';
        } else if (isCap) {
          bg = dtInfo.capBg;
          fg = dtInfo.capText;
          leftBar = dtInfo.borderColor;
        } else if (s.highlight) {
          bg = '#ede0d4';
          fg = '#432818';
          leftBar = '#9c6644';
        }

        ctx.fillStyle = bg;
        ctx.fillRect(x0, y, W, r.h);
        if (leftBar) {
          ctx.fillStyle = leftBar;
          ctx.fillRect(x0, y, 4, r.h);
        }

        // Subtle vertical lines (4 columns)
        ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        ctx.beginPath();
        ctx.moveTo(x0 + col1W, y); ctx.lineTo(x0 + col1W, y + r.h);
        ctx.moveTo(x0 + col1W + col2W, y); ctx.lineTo(x0 + col1W + col2W, y + r.h);
        ctx.moveTo(x0 + col1W + col2W + col3W, y); ctx.lineTo(x0 + col1W + col2W + col3W, y + r.h);
        ctx.stroke();

        // Draw wrapped texts vertically centered
        const drawCenteredLines = (lines, cx, align, font, color) => {
          ctx.font = font;
          ctx.fillStyle = color;
          ctx.textAlign = align;
          const blockH = lines.length * lineH;
          let ty = y + (r.h - blockH) / 2 + lineH / 2;
          for (const ln of lines) {
            ctx.fillText(ln, cx, ty);
            ty += lineH;
          }
        };

        drawCenteredLines(r.lLines, x0 + 10, 'left', fontBold, fg);
        drawCenteredLines(r.vLines, x0 + col1W + col2W / 2, 'center', fontBold, isMissing ? '#dc2626' : fg);
        const rowQtyDisplay = (s.qty || '').trim() || (isCap ? String(b.quantity || '—') : '');
        if (rowQtyDisplay) {
          drawCenteredLines([rowQtyDisplay], x0 + col1W + col2W + col3W / 2, 'center', '800 13.5px "Segoe UI", Arial, sans-serif', fg);
        }
        drawCenteredLines(r.nLines, x0 + col1W + col2W + col3W + 10, 'left', fontBase, isMissing || isCap || s.highlight ? fg : '#475569');
        ctx.textAlign = 'left';

        y += r.h;
        if (idx < measuredRows.length - 1) {
          ctx.save();
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = '#cbd5e1';
          ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + W, y); ctx.stroke();
          ctx.restore();
        }
      });

      // 5. Optional footer description
      if (footerH > 0) {
        ctx.strokeStyle = '#cbd5e1';
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + W, y); ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x0, y, W, footerH);
        ctx.font = fontBase;
        ctx.fillStyle = '#334155';
        let ty = y + 16;
        for (const ln of descLines) {
          ctx.fillText(ln, x0 + 12, ty);
          ty += 17;
        }
        y += footerH;
      }

      // Outer border
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x0, pad, W, totalTableH);

      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Không thể tạo ảnh PNG.'));
      }, 'image/png');
    });
  }

  async function copyBriefPngToClipboard(b) {
    try {
      const blob = await renderBriefToPngBlob(b);
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        toast('Đã copy ảnh phiếu! Mở Zalo và bấm Ctrl+V để gửi ngay.', 'success');
      } else {
        const comp = getCustomerCompanyOnly(b.customerId).replace(/[^\w\u00C0-\u1EF9-]+/g, '_');
        triggerDownload(blob, `Phieu_${b.code.replace(/\//g, '-')}_${comp}.png`);
        toast('Trình duyệt không hỗ trợ copy trực tiếp — đã tải xuống file PNG!', 'success');
      }
    } catch (err) {
      // Fallback to download if clipboard permission denied
      try {
        const blob = await renderBriefToPngBlob(b);
        const comp = getCustomerCompanyOnly(b.customerId).replace(/[^\w\u00C0-\u1EF9-]+/g, '_');
        triggerDownload(blob, `Phieu_${b.code.replace(/\//g, '-')}_${comp}.png`);
        toast('Đã tải xuống ảnh PNG (hãy gửi file này qua Zalo)!', 'success');
      } catch (e2) {
        toast('Lỗi tạo ảnh PNG: ' + e2.message, 'error');
      }
    }
  }

  async function downloadBriefPng(b) {
    try {
      const blob = await renderBriefToPngBlob(b);
      const comp = getCustomerCompanyOnly(b.customerId).replace(/[^\w\u00C0-\u1EF9-]+/g, '_');
      triggerDownload(blob, `Phieu_${b.code.replace(/\//g, '-')}_${comp}.png`);
      toast('Đã tải xuống ảnh PNG sắc nét!', 'success');
    } catch (err) {
      toast('Lỗi tải ảnh PNG: ' + err.message, 'error');
    }
  }

  // ==================== BRIEF DETAIL ====================
  async function openBriefDetail(briefId) {
    const b = state.briefs.find((x) => x.id === briefId);
    if (!b) return;
    if (state.activeDetailBriefId !== briefId) {
      state.activeLogFilter = 'all';
      state.activeLogDraftType = 'chat';
    }
    state.activeDetailBriefId = briefId;
    const customer = getCustomer(b.customerId);
    const attachments = await QLKHDB.getAttachmentsByBrief(briefId);
    const dl = deadlineStatus(b.deadline, b.status);
    const v = validateBriefCompleteness(b, customer);

    $('#detailBriefCode').textContent = `${b.code} • ${b.revision || 'Rev. 01'}`;
    $('#detailBriefTitle').textContent = `${getCustomerCompanyOnly(b.customerId)} — ${b.title}`;

    // Lock / unlock export buttons strictly based on completeness
    const btnPrint = $('#btnPrintBrief');
    const btnExcel = $('#btnExportExcelBrief');
    const btnCopyPng = $('#btnCopyPngBrief');
    const btnDlPng = $('#btnDownloadPngBrief');
    btnPrint.disabled = !v.isComplete;
    btnExcel.disabled = !v.isComplete;
    btnCopyPng.disabled = !v.isComplete;
    btnDlPng.disabled = !v.isComplete;
    const lockMsg = 'Chưa đủ thông tin bắt buộc — hãy bổ sung trước khi xuất phiếu';
    btnPrint.title = v.isComplete ? 'Xuất PDF / In phiếu yêu cầu' : lockMsg;
    btnExcel.title = v.isComplete ? 'Xuất file Excel gửi khách hàng' : lockMsg;
    btnCopyPng.title = v.isComplete ? 'Copy ảnh PNG gửi Zalo (Ctrl+V)' : lockMsg;
    btnDlPng.title = v.isComplete ? 'Tải xuống ảnh PNG của phiếu' : lockMsg;

    const statusBannerHtml = v.isComplete
      ? `<div class="validation-banner ok-banner" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
           <span><strong>✓ Hồ sơ đã đầy đủ (${v.filledCount}/${v.totalRequired} mục)</strong> — Sẵn sàng xuất phiếu PDF / Excel gửi khách hàng xác nhận.</span>
         </div>`
      : `<div class="validation-banner">
           <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
             <strong>⚠ Chưa thể xuất phiếu gửi khách hàng — còn thiếu ${v.missing.length} thông tin bắt buộc:</strong>
             <button class="btn btn-primary btn-sm" id="btnFixMissingNow">Bổ sung ngay</button>
           </div>
           <ul>${v.missing.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
         </div>`;

    $('#briefDetailBody').innerHTML = `
      ${statusBannerHtml}

      <div class="detail-meta-bar">
        <span class="badge prio-${esc(b.priority)}">${esc(PRIORITY_MAP[b.priority] || b.priority)}</span>
        <span class="${dl.cls}">📅 Hạn bàn giao: ${dl.label}</span>
        <div style="margin-left:auto;display:flex;align-items:center;gap:8px">
          <label for="detailQuickStatus" style="font-size:12px;color:var(--text-muted)">Trạng thái:</label>
          <select id="detailQuickStatus" class="select-input" style="padding:4px 8px;font-size:12.5px">
            ${Object.entries(STATUS_MAP)
        .map(([k, val]) => `<option value="${k}" ${b.status === k ? 'selected' : ''}>${val}</option>`)
        .join('')}
          </select>
        </div>
      </div>

      ${buildConfirmationDocumentHtml(b)}

      ${(b.cadFolder || '').trim()
        ? `<div class="cad-path-bar">
               <div><strong>📁 Thư mục bản vẽ CAD:</strong> <span class="cad-path-code">${esc(b.cadFolder)}</span></div>
               <button type="button" class="btn btn-outline btn-sm" id="btnCopyCadPath">Copy đường dẫn</button>
             </div>`
        : ''
      }

      <div class="detail-block">
        <h3>Checklist kiểm tra nội bộ (${(b.checklist || []).filter((x) => x.done).length}/${(b.checklist || []).length})</h3>
        ${!b.checklist || b.checklist.length === 0
        ? '<div style="color:var(--text-light);font-size:13px">Chưa có đầu mục kiểm tra.</div>'
        : `<ul class="checklist-items">${b.checklist
          .map(
            (item, idx) => `
              <li class="checklist-item ${item.done ? 'done' : ''}">
                <input type="checkbox" ${item.done ? 'checked' : ''} data-toggle-detail-check="${idx}" />
                <span>${esc(item.text)}</span>
              </li>`
          )
          .join('')}</ul>`
      }
      </div>

      <div class="detail-block">
        <h3>Tài liệu đính kèm Google Drive (${(b.driveLinks || []).length})</h3>
        ${!b.driveLinks || b.driveLinks.length === 0
        ? '<div style="color:var(--text-light);font-size:13px">Chưa gắn link tài liệu Google Drive. Nhấn <strong>Chỉnh sửa</strong> để thêm link.</div>'
        : `<ul class="drive-links-list" style="margin-top:0">${b.driveLinks
          .map(
            (lk) => `
              <li class="drive-link-item">
                <div class="drive-link-main">
                  <span class="drive-link-name">📄 ${esc(lk.name)}</span>
                  <a class="drive-link-url" href="${esc(lk.url)}" target="_blank" rel="noopener noreferrer">${esc(lk.url)}</a>
                </div>
                <div class="drive-link-actions">
                  <button type="button" class="btn btn-outline btn-sm" data-copy-drive-link="${esc(lk.url)}">Copy link</button>
                  <a class="btn btn-primary btn-sm" href="${esc(lk.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">Mở / Tải ↗</a>
                </div>
              </li>`
          )
          .join('')}</ul>`
      }
      </div>

      ${(() => {
        const allLogs = Array.isArray(b.logs) ? b.logs : [];
        const chatCount = allLogs.filter((l) => (l.type || 'chat') !== 'design').length;
        const designCount = allLogs.filter((l) => l.type === 'design').length;
        const activeFilter = state.activeLogFilter || 'all';
        const draftType = state.activeLogDraftType || 'chat';
        const filteredLogs = allLogs
          .map((l, idx) => ({ l, idx }))
          .filter(({ l }) => {
            const t = l.type === 'design' ? 'design' : 'chat';
            if (activeFilter === 'design') return t === 'design';
            if (activeFilter === 'chat') return t === 'chat';
            return true;
          })
          .sort((a, z) => {
            const pinDiff = (z.l.pinned ? 1 : 0) - (a.l.pinned ? 1 : 0);
            if (pinDiff !== 0) return pinDiff;
            return z.idx - a.idx;
          });

        const listHtml =
          filteredLogs.length === 0
            ? `<div style="color:var(--text-light);font-size:13px">${allLogs.length === 0 ? 'Chưa có nhật ký trao đổi hoặc thông tin thiết kế.' : 'Không có mục nào thuộc phân loại đang lọc.'}</div>`
            : filteredLogs
                .map(({ l, idx }) => {
                  const isDesign = l.type === 'design';
                  const isPinned = Boolean(l.pinned);
                  return `
                <div class="log-item ${isDesign ? 'log-item-design' : 'log-item-chat'} ${isPinned ? 'log-item-pinned' : ''}" data-log-index="${idx}">
                  <div class="log-item-header">
                    <div class="log-item-meta">
                      <span class="log-type-badge ${isDesign ? 'design' : 'chat'}">${isDesign ? '🛠️ Thông tin thiết kế' : '💬 Trao đổi'}</span>
                      ${isPinned ? '<span class="log-pin-badge">📌 Đã ghim</span>' : ''}
                      <span class="log-time">
                        ${formatDateTime(l.time)}${l.editedAt ? ` <span class="log-edited">(đã sửa ${formatDateTime(l.editedAt)})</span>` : ''}
                      </span>
                    </div>
                    <div class="log-item-actions">
                      <button type="button" class="log-action-btn ${isPinned ? 'pinned' : ''}" data-pin-log="${idx}" title="${isPinned ? 'Bỏ ghim mục này' : 'Ghim lên đầu danh sách'}">${isPinned ? 'Bỏ ghim' : '📌 Ghim'}</button>
                      <button type="button" class="log-action-btn" data-edit-log="${idx}" title="Chỉnh sửa nội dung">Sửa</button>
                      <button type="button" class="log-action-btn danger" data-delete-log="${idx}" title="Xóa mục nhật ký này">Xóa</button>
                    </div>
                  </div>
                  <div class="log-text">${esc(l.text)}</div>
                </div>`;
                })
                .join('');

        return `
      <div class="detail-block">
        <div class="log-section-head">
          <h3>Nhật ký trao đổi &amp; Thông tin thiết kế</h3>
          <div class="log-filter-bar" role="group" aria-label="Lọc nhật ký">
            <button type="button" class="log-filter-btn ${activeFilter === 'all' ? 'active' : ''}" data-log-filter="all">Tất cả (${allLogs.length})</button>
            <button type="button" class="log-filter-btn ${activeFilter === 'chat' ? 'active' : ''}" data-log-filter="chat">💬 Trao đổi (${chatCount})</button>
            <button type="button" class="log-filter-btn ${activeFilter === 'design' ? 'active' : ''}" data-log-filter="design">🛠️ Thiết kế (${designCount})</button>
          </div>
        </div>
        <div class="log-compose-bar">
          <div class="log-type-toggle" role="group" aria-label="Chọn loại nội dung">
            <button type="button" class="log-type-btn ${draftType === 'chat' ? 'active chat' : ''}" data-select-log-type="chat">💬 Trao đổi khách</button>
            <button type="button" class="log-type-btn ${draftType === 'design' ? 'active design' : ''}" data-select-log-type="design">🛠️ Thông tin thiết kế</button>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-outline btn-sm log-tpl-btn" id="btnInsertDesignTplCooler" title="Chèn khung thông tin thiết kế mẫu Dàn lạnh">+ Khung TK Dàn lạnh</button>
            <button type="button" class="btn btn-outline btn-sm log-tpl-btn" id="btnInsertDesignTplFcu" title="Chèn khung thông tin thiết kế mẫu FCU">+ Khung TK FCU</button>
          </div>
        </div>
        <div class="log-form">
          <textarea id="inputNewLog" rows="3" placeholder="${draftType === 'design' ? 'Nhập thông tin thiết kế chốt (Model, bước cánh, hàng ống, quạt, lưu ý xưởng... • Ctrl+Enter để lưu)' : 'Ghi chú trao đổi / thay đổi từ khách (Enter để xuống dòng, Ctrl+Enter để lưu nhanh)...'}"></textarea>
          <button type="button" class="btn btn-primary btn-sm" id="btnAddLog">${draftType === 'design' ? 'Lưu thông tin TK' : 'Ghi nhật ký'}</button>
        </div>
        <div class="log-list" id="detailLogList">
          ${listHtml}
        </div>
      </div>`;
      })()}

      <div class="modal-footer" style="justify-content:space-between">
        <button class="btn btn-danger-outline" id="btnDeleteBrief">Xóa phiếu này</button>
        <button class="btn btn-outline" data-close="modalBriefDetail">Đóng</button>
      </div>
    `;

    const fixBtn = $('#btnFixMissingNow');
    if (fixBtn) {
      fixBtn.onclick = () => {
        closeModal('modalBriefDetail');
        openBriefForm(b);
      };
    }

    $('#detailQuickStatus').onchange = async (e) => {
      b.status = e.target.value;
      b.updatedAt = new Date().toISOString();
      await QLKHDB.saveBrief(b);
      await reloadData();
      scheduleCloudPush();
      toast(`Đã chuyển trạng thái sang "${STATUS_MAP[b.status]}"`, 'success');
    };

    const buildDesignLogTemplate = (kind) => {
      const compName = getCustomerCompanyOnly(b.customerId);
      const ctyLine = compName && compName !== '—'
        ? `${/^cty/i.test(compName) ? compName : 'Cty ' + compName}${b.contactInfo ? ` (${b.contactInfo})` : ''}`
        : 'Cty ...';
      const refVal = getSpecVal(b, 'refrigerant');
      const opVal = getSpecVal(b, 'operation');
      const capVal = getSpecVal(b, 'capacity');
      const { items: sumItems } = getBriefProductSummaries(b);
      const firstQty = (sumItems[0] && sumItems[0].qty) || b.quantity || '1';
      const tempVal = getSpecVal(b, 'temp');
      const tubeVal = getSpecVal(b, 'tube');
      const finsVal = getSpecVal(b, 'fins');
      const defrostVal = getSpecVal(b, 'defrost');
      const airThrowVal = getSpecVal(b, 'air_throw');
      const mediumOpLine = [refVal || (kind === 'fcu' ? 'Nước' : '...'), opVal || (kind === 'fcu' ? 'Bơm' : '...')].join(' / ');
      const capLine = `Công suất: ${capVal || '...kW'} - ${firstQty} bộ`;
      const hasPitchInTube = /\d+\s*[x×]\s*\d+/i.test(tubeVal || '');
      const coilLine = hasPitchInTube
        ? `Ống ${tubeVal} - lá ${finsVal || '...'}`
        : `Ống ${tubeVal || '...'} tim ... - lá ${finsVal || '...'}`;

      if (kind === 'fcu') {
        return [
          ctyLine,
          b.title || 'Dàn FCU',
          mediumOpLine,
          capLine,
          'Công suất dự phòng: +%',
          `Nhiệt nước vào/ra: ${tempVal || '+.../+...'}`,
          'Nhiệt độ phòng: +... đến +...',
          coilLine,
          'Khe lá: ...mm',
          '... quạt ... - Chậm/Nhanh',
          'Tốc độ gió: ... m/s (...Pa)',
          '... mạch (...m/mạch)',
          `*Định hướng gió (khoảng thổi xa ~${airThrowVal || '...m'})`,
          '',
          'Hệ số tiêu chuẩn: 10%',
        ].join('\n');
      }

      return [
        ctyLine,
        b.title || 'Dàn lạnh kho trữ',
        mediumOpLine,
        capLine,
        'Công suất dự phòng: +%',
        `Nhiệt độ bay hơi/phòng: ${tempVal || '-.../-...'} (...K)`,
        coilLine,
        'Khe lá: ...mm',
        '... quạt ... - CHẬM/NHANH',
        'Tốc độ gió: ... m/s (...Pa)',
        '... mạch (...m/mạch)',
        `Xả đá: ${defrostVal || '...'}`,
        '',
        'Hệ số tiêu chuẩn: 5%',
      ].join('\n');
    };

    const updateComposeLogTypeUi = (nextType) => {
      state.activeLogDraftType = nextType === 'design' ? 'design' : 'chat';
      $$('#briefDetailBody [data-select-log-type]').forEach((btn) => {
        const t = btn.dataset.selectLogType;
        btn.classList.toggle('active', t === state.activeLogDraftType);
        btn.classList.toggle('chat', t === 'chat' && t === state.activeLogDraftType);
        btn.classList.toggle('design', t === 'design' && t === state.activeLogDraftType);
      });
      const inp = $('#inputNewLog');
      const addBtn = $('#btnAddLog');
      if (inp) {
        inp.placeholder =
          state.activeLogDraftType === 'design'
            ? 'Nhập thông tin thiết kế chốt (Model, bước cánh, hàng ống, quạt, lưu ý xưởng... • Ctrl+Enter để lưu)'
            : 'Ghi chú trao đổi / thay đổi từ khách (Enter để xuống dòng, Ctrl+Enter để lưu nhanh)...';
      }
      if (addBtn) {
        addBtn.textContent = state.activeLogDraftType === 'design' ? 'Lưu thông tin TK' : 'Ghi nhật ký';
      }
    };

    $$('#briefDetailBody [data-select-log-type]').forEach((btn) => {
      btn.onclick = () => updateComposeLogTypeUi(btn.dataset.selectLogType);
    });

    $$('#briefDetailBody [data-log-filter]').forEach((btn) => {
      btn.onclick = () => {
        state.activeLogFilter = btn.dataset.logFilter || 'all';
        openBriefDetail(briefId);
      };
    });

    const insertDesignTpl = (kind) => {
      updateComposeLogTypeUi('design');
      const inp = $('#inputNewLog');
      if (!inp) return;
      const tplText = buildDesignLogTemplate(kind);
      const cur = inp.value.trim();
      inp.value = cur ? `${cur}\n\n${tplText}` : tplText;
      inp.rows = Math.min(18, Math.max(10, inp.value.split('\n').length + 1));
      inp.focus();
    };

    const btnInsertCooler = $('#btnInsertDesignTplCooler');
    if (btnInsertCooler) btnInsertCooler.onclick = () => insertDesignTpl('cooler');
    const btnInsertFcu = $('#btnInsertDesignTplFcu');
    if (btnInsertFcu) btnInsertFcu.onclick = () => insertDesignTpl('fcu');

    const submitNewLog = async () => {
      const txt = $('#inputNewLog').value.trim();
      if (!txt) return;
      const logType = state.activeLogDraftType === 'design' ? 'design' : 'chat';
      b.logs = b.logs || [];
      b.logs.push({
        time: new Date().toISOString(),
        type: logType,
        pinned: logType === 'design' && !b.logs.some((x) => x.pinned && x.type === 'design'),
        text: txt,
      });
      b.updatedAt = new Date().toISOString();
      await QLKHDB.saveBrief(b);
      await reloadData();
      scheduleCloudPush();
      openBriefDetail(briefId);
      toast(logType === 'design' ? 'Đã lưu thông tin thiết kế' : 'Đã ghi nhật ký trao đổi', 'success');
    };

    $('#btnAddLog').onclick = submitNewLog;
    $('#inputNewLog').addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        submitNewLog();
      }
    });

    const detailLogList = $('#detailLogList');
    if (detailLogList) {
      detailLogList.querySelectorAll('[data-pin-log]').forEach((btn) => {
        btn.onclick = async () => {
          const idx = Number(btn.dataset.pinLog);
          if (!b.logs || !b.logs[idx]) return;
          b.logs[idx].pinned = !b.logs[idx].pinned;
          b.updatedAt = new Date().toISOString();
          await QLKHDB.saveBrief(b);
          await reloadData();
          scheduleCloudPush();
          openBriefDetail(briefId);
          toast(b.logs[idx].pinned ? 'Đã ghim lên đầu danh sách' : 'Đã bỏ ghim');
        };
      });

      detailLogList.querySelectorAll('[data-edit-log]').forEach((btn) => {
        btn.onclick = () => {
          const idx = Number(btn.dataset.editLog);
          if (!b.logs || !b.logs[idx]) return;
          const itemEl = detailLogList.querySelector(`.log-item[data-log-index="${idx}"]`);
          if (!itemEl || itemEl.classList.contains('editing')) return;
          itemEl.classList.add('editing');

          const currentText = b.logs[idx].text || '';
          const currentType = b.logs[idx].type === 'design' ? 'design' : 'chat';
          const textEl = itemEl.querySelector('.log-text');
          const actionsEl = itemEl.querySelector('.log-item-actions');
          if (actionsEl) actionsEl.style.display = 'none';

          const editWrap = document.createElement('div');
          editWrap.className = 'log-edit-wrap';
          editWrap.innerHTML = `
            <div style="display:flex;align-items:center;gap:8px">
              <label style="font-size:12px;color:var(--text-muted);font-weight:600">Phân loại:</label>
              <select class="select-input" data-edit-log-type style="padding:4px 8px;font-size:12px">
                <option value="chat" ${currentType === 'chat' ? 'selected' : ''}>💬 Trao đổi khách</option>
                <option value="design" ${currentType === 'design' ? 'selected' : ''}>🛠️ Thông tin thiết kế</option>
              </select>
            </div>
            <textarea class="log-edit-textarea" rows="${Math.max(3, Math.min(10, currentText.split('\n').length + 1))}"></textarea>
            <div class="log-edit-actions">
              <button type="button" class="btn btn-outline btn-sm" data-cancel-edit-log>Hủy</button>
              <button type="button" class="btn btn-primary btn-sm" data-save-edit-log>Lưu thay đổi</button>
            </div>
          `;
          const ta = editWrap.querySelector('.log-edit-textarea');
          const typeSel = editWrap.querySelector('[data-edit-log-type]');
          ta.value = currentText;
          textEl.replaceWith(editWrap);
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);

          const saveEdit = async () => {
            const updated = ta.value.trim();
            if (!updated) {
              toast('Nội dung không được để trống', 'error');
              ta.focus();
              return;
            }
            b.logs[idx].text = updated;
            b.logs[idx].type = typeSel ? typeSel.value : currentType;
            b.logs[idx].editedAt = new Date().toISOString();
            b.updatedAt = new Date().toISOString();
            await QLKHDB.saveBrief(b);
            await reloadData();
            scheduleCloudPush();
            openBriefDetail(briefId);
            toast('Đã cập nhật nội dung', 'success');
          };

          const cancelEdit = () => {
            openBriefDetail(briefId);
          };

          editWrap.querySelector('[data-save-edit-log]').onclick = saveEdit;
          editWrap.querySelector('[data-cancel-edit-log]').onclick = cancelEdit;
          ta.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              saveEdit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              cancelEdit();
            }
          });
        };
      });

      detailLogList.querySelectorAll('[data-delete-log]').forEach((btn) => {
        btn.onclick = async () => {
          const idx = Number(btn.dataset.deleteLog);
          if (!b.logs || !b.logs[idx]) return;
          if (!confirm('Xác nhận xóa mục nhật ký trao đổi này?')) return;
          b.logs.splice(idx, 1);
          b.updatedAt = new Date().toISOString();
          await QLKHDB.saveBrief(b);
          await reloadData();
          scheduleCloudPush();
          openBriefDetail(briefId);
          toast('Đã xóa mục nhật ký trao đổi');
        };
      });
    }

    $('#btnDeleteBrief').onclick = async () => {
      if (!confirm(`Xác nhận xóa phiếu "${b.code} — ${b.title}"?`)) return;
      await QLKHDB.deleteBrief(b.id);
      closeModal('modalBriefDetail');
      await reloadData();
      scheduleCloudPush();
      toast('Đã xóa phiếu yêu cầu');
    };

    $('#btnEditFromDetail').onclick = () => {
      closeModal('modalBriefDetail');
      openBriefForm(b);
    };
    $('#btnReuseFromDetail').onclick = () => {
      closeModal('modalBriefDetail');
      openBriefForm(b, '', 'da_co');
    };
    $('#btnCloneEditFromDetail').onclick = () => {
      closeModal('modalBriefDetail');
      openBriefForm(b, '', 'thiet_ke');
    };
    const copyCadBtn = $('#btnCopyCadPath');
    if (copyCadBtn) {
      copyCadBtn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(b.cadFolder);
          toast('Đã copy đường dẫn thư mục CAD! Dán vào File Explorer để mở.', 'success');
        } catch {
          prompt('Copy đường dẫn thư mục bản vẽ CAD:', b.cadFolder);
        }
      };
    }

    btnPrint.onclick = () => {
      if (!v.isComplete) return toast('Chưa đủ thông tin bắt buộc để xuất phiếu!', 'error');
      printBrief(b, attachments);
    };
    btnExcel.onclick = () => {
      if (!v.isComplete) return toast('Chưa đủ thông tin bắt buộc để xuất phiếu!', 'error');
      exportBriefToExcel(b);
    };
    btnCopyPng.onclick = () => {
      if (!v.isComplete) return toast('Chưa đủ thông tin bắt buộc để xuất ảnh!', 'error');
      copyBriefPngToClipboard(b);
    };
    btnDlPng.onclick = () => {
      if (!v.isComplete) return toast('Chưa đủ thông tin bắt buộc để xuất ảnh!', 'error');
      downloadBriefPng(b);
    };

    openModal('modalBriefDetail');
    requestAnimationFrame(() => autoFitSpecificationWidth($('#briefDetailBody')));
  }

  // ==================== EXPORT EXCEL (.xls) MODERN REFERENCE FORMAT ====================
  function exportBriefToExcel(b) {
    const c = getCustomer(b.customerId) || {};
    const specs = b.specs || [];

    const needsWiderExcel = specs.some(
      (s) =>
        (s.label || '').length > 26 ||
        (s.value || '').length > 26 ||
        (s.note || '').length > 24
    );
    const tblW = needsWiderExcel ? 840 : 720;
    const col3W = 66;
    const col1W = needsWiderExcel ? 265 : 225;
    const col2W = needsWiderExcel ? 275 : 235;
    const col4W = tblW - col1W - col2W - col3W;

    const rows = specs
      .map((s, idx) => {
        if (s.isGroupHeader) {
          const hasRight = Boolean((s.qty || '').trim() || (s.note || '').trim());
          const groupRow = !hasRight
            ? `<tr><td colspan="4" style="background:#E2E8F0;color:#0F172A;font-weight:bold;font-size:11pt;border:1px solid #94A3B8;padding:8px 10px;">${esc(s.label || 'Loại sản phẩm')}</td></tr>`
            : `
            <tr>
              <td colspan="2" style="background:#E2E8F0;color:#0F172A;font-weight:bold;font-size:11pt;border:1px solid #94A3B8;padding:8px 10px;">${esc(s.label || 'Loại sản phẩm')}</td>
              <td style="background:#E2E8F0;color:#0F172A;text-align:center;font-weight:bold;border:1px solid #94A3B8;padding:8px 6px;">${(s.qty || '').trim() ? esc(formatUnitLabel(s.qty)) : ''}</td>
              <td style="background:#E2E8F0;color:#334155;border:1px solid #94A3B8;padding:8px 10px;">${esc(s.note || '')}</td>
            </tr>`;
          const subHeader = `
            <tr>
              <th colspan="2" style="background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;padding:7px;text-align:center;">THÔNG SỐ</th>
              <th style="background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;padding:7px;text-align:center;">SỐ LƯỢNG</th>
              <th style="background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;padding:7px;text-align:center;">LƯU Ý</th>
            </tr>`;
          return groupRow + subHeader;
        }
        const isCap = isCapacitySpecRow(s);
        const capCol = getRowCapColor(s, b.designType);
        const rowDt = getDesignTypeInfo(capCol);
        const bg = isCap
          ? `background:${rowDt.capBg};color:${rowDt.capText};font-weight:bold;`
          : s.highlight
            ? 'background:#EDE0D4;color:#432818;font-weight:bold;'
            : idx % 2 === 1
              ? 'background:#F1F5F9;'
              : 'background:#FFFFFF;';
        return `
          <tr>
            <td style="${bg}font-weight:bold;border:1px solid #CBD5E1;padding:7px 10px;white-space:normal;word-wrap:break-word;">- ${esc(s.label)}</td>
            <td style="${bg}text-align:center;font-weight:bold;border:1px solid #CBD5E1;padding:7px 10px;white-space:normal;word-wrap:break-word;">${esc(s.value)}</td>
            <td style="${bg}text-align:center;font-weight:bold;border:1px solid #CBD5E1;padding:7px 10px;">${(s.qty || '').trim() ? esc(s.qty) : isCap ? esc(b.quantity || '—') : ''}</td>
            <td style="${bg}border:1px solid #CBD5E1;padding:7px 10px;white-space:normal;word-wrap:break-word;">${esc(s.note || '')}</td>
          </tr>`;
      })
      .join('');

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8" /></head>
      <body>
        <table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10.5pt;width:${tblW}px;table-layout:fixed;">
          <colgroup>
            <col style="width:${col1W}px" />
            <col style="width:${col2W}px" />
            <col style="width:${col3W}px" />
            <col style="width:${col4W}px" />
          </colgroup>
          <tr>
            <td style="font-weight:bold;color:#0F172A;border:1px solid #CBD5E1;background:#F8FAFC;padding:7px 10px;width:${col1W}px;"><span style="color:#475569;font-size:10pt;">Khách hàng:</span> &nbsp;<span style="font-size:11.5pt;">${esc(c.company || '—')}</span>${(b.projectName || '').trim() ? '<br/><span style="color:#475569;font-size:9pt;font-weight:normal;">Dự án: <b>' + esc(b.projectName) + '</b></span>' : ''}</td>
            <td colspan="2" style="font-size:9.5pt;font-weight:bold;color:#0F172A;border:1px solid #CBD5E1;background:#F8FAFC;padding:7px 10px;width:${col2W + col3W}px;"><span style="color:#475569;font-size:10pt;">Liên hệ:</span> &nbsp;${esc(b.contactInfo || '')}</td>
            <td style="text-align:right;font-family:Consolas,monospace;font-size:10pt;font-weight:bold;color:#1D4ED8;border:1px solid #CBD5E1;background:#F8FAFC;padding:7px 10px;width:${col4W}px;">${esc(b.code)}</td>
          </tr>
          <tr>
            <td colspan="3" style="background:#FFFFFF;color:#0F172A;font-weight:bold;font-size:12pt;padding:8px 10px;border:1px solid #CBD5E1;">${esc(b.title)}</td>
            <td style="background:#FFFFFF;color:#334155;text-align:right;font-weight:bold;padding:8px 10px;border:1px solid #CBD5E1;">${formatDate(b.receivedDate)}${b.headerNote ? '<br/><span style="font-weight:normal;font-size:9pt;">' + esc(b.headerNote) + '</span>' : ''}</td>
          </tr>
          ${
            specs.length > 0 && specs[0].isGroupHeader
              ? ''
              : `<tr>
            <th colspan="2" style="background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;padding:7px;text-align:center;">THÔNG SỐ</th>
            <th style="background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;padding:7px;text-align:center;">SỐ LƯỢNG</th>
            <th style="background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;padding:7px;text-align:center;">LƯU Ý</th>
          </tr>`
          }
          ${rows}
          ${b.description ? `<tr><td colspan="4" style="border:1px solid #CBD5E1;background:#F8FAFC;padding:8px 10px;font-size:9.5pt;"><b>Ghi chú:</b> ${esc(b.description)}</td></tr>` : ''}
        </table>
      </body>
      </html>`;

    const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const safeComp = (c.company || 'KH').replace(/[^\w\u00C0-\u1EF9-]+/g, '_');
    triggerDownload(blob, `Phieu_YC_${b.code}_${safeComp}.xls`);
    toast('Đã xuất phiếu Excel theo mẫu chuẩn!', 'success');
  }

  // ==================== LIGHTBOX & DOWNLOAD ====================
  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function openPreview(name, type, blob) {
    const ext = getFileExt(name);
    const isImage = (type && type.startsWith('image/')) || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext);
    const isPdf = type === 'application/pdf' || ext === 'pdf';

    if (!isImage && !isPdf) {
      triggerDownload(blob, name);
      toast(`Đang tải xuống file ${name}`);
      return;
    }

    if (state.activeLightboxUrl) URL.revokeObjectURL(state.activeLightboxUrl);
    const url = URL.createObjectURL(blob);
    state.activeLightboxUrl = url;
    state.activeLightboxFile = { name, blob };

    $('#lightboxTitle').textContent = name;
    $('#lightboxContent').innerHTML = isImage
      ? `<img src="${url}" alt="${esc(name)}" />`
      : `<iframe src="${url}" title="${esc(name)}"></iframe>`;
    $('#lightbox').classList.add('open');
    $('#lightbox').setAttribute('aria-hidden', 'false');
  }

  function closeLightbox() {
    $('#lightbox').classList.remove('open');
    $('#lightbox').setAttribute('aria-hidden', 'true');
    $('#lightboxContent').innerHTML = '';
    if (state.activeLightboxUrl) {
      URL.revokeObjectURL(state.activeLightboxUrl);
      state.activeLightboxUrl = null;
    }
  }

  // ==================== PRINT BRIEF ====================
  function printBrief(b, attachments) {
    const images = attachments.filter((a) => a.type && a.type.startsWith('image/'));
    const imgHtml = images
      .map((img) => {
        const url = URL.createObjectURL(img.blob);
        return `<div><img src="${url}" alt="${esc(img.name)}" /><div style="font-size:11px;text-align:center;margin-top:4px">${esc(img.name)}</div></div>`;
      })
      .join('');

    const isWide = Boolean($('#briefDetailBody .confirm-doc.doc-wide'));
    $('#printArea').innerHTML = `
      ${buildConfirmationDocumentHtml(b)}
      ${images.length
        ? `<div style="margin-top:16px;page-break-before:auto">
               <h3 style="margin:0 0 8px;font-size:13.5px;border-bottom:1px solid #94a3b8;padding-bottom:4px">PHỤ LỤC HÌNH ẢNH MẶT BẰNG / TÀI LIỆU THAM KHẢO</h3>
               <div class="print-images">${imgHtml}</div>
             </div>`
        : ''
      }
    `;
    if (isWide) {
      const printDoc = $('#printArea .confirm-doc');
      if (printDoc) printDoc.classList.add('doc-wide');
    }

    setTimeout(() => window.print(), 180);
  }

  // ==================== BACKUP & NOTEBOOKLM EXPORTS ====================
  async function handleExportBackupJson() {
    try {
      toast('Đang đóng gói dữ liệu sao lưu JSON...');
      const data = await QLKHDB.exportAll();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const dateStamp = new Date().toISOString().slice(0, 10);
      triggerDownload(blob, `HDesign_DesignBrief_Backup_${dateStamp}.json`);
      closeModal('modalBackupExport');
      toast('Đã tải xuống file sao lưu JSON thành công!', 'success');
    } catch (err) {
      toast('Lỗi khi sao lưu: ' + err.message, 'error');
    }
  }

  function handleExportNotebookMarkdown() {
    const p = state.companyProfile;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const lines = [];
    lines.push(`# HỒ SƠ DỮ LIỆU KHÁCH HÀNG & PHIẾU YÊU CẦU THIẾT KẾ — ${p.name || 'H-Design — Design Information'}`);
    lines.push(`- Ngày xuất dữ liệu: ${formatDate(dateStamp)}`);
    lines.push(`- Tổng số khách hàng: ${state.customers.length}`);
    lines.push(`- Tổng số phiếu yêu cầu thiết kế: ${state.briefs.length}`);
    lines.push('');

    lines.push('## PHẦN 1: DANH SÁCH KHÁCH HÀNG & THÓI QUEN ĐẶT HÀNG');
    lines.push('');
    for (const c of state.customers) {
      const habit = analyzeCustomerHabits(c.id);
      lines.push(`### ${c.code} — ${c.company || c.name}`);
      lines.push(`- **Người đại diện / Liên hệ:** ${c.name || '—'}`);
      lines.push(`- **Điện thoại / Zalo:** ${c.phone || '—'}`);
      if (c.email) lines.push(`- **Email:** ${c.email}`);
      if (c.industry) lines.push(`- **Lĩnh vực:** ${c.industry}`);
      if (c.address) lines.push(`- **Địa chỉ:** ${c.address}`);
      if (c.notes) lines.push(`- **Ghi chú & Thói quen làm việc:** ${c.notes}`);
      if (habit) {
        const favs = Object.values(habit.favoriteSpecs)
          .map((f) => `${f.label}: ${f.value}`)
          .join(' | ');
        lines.push(`- **Thống kê đặt hàng:** ${habit.totalBriefs} phiếu (${habit.totalUnits} bộ/cái), đặt gần nhất ${formatDate(habit.lastOrderDate)}, hay đặt nhất: ${habit.topEquip || '—'}`);
        if (favs) lines.push(`- **Cấu hình kỹ thuật ưa dùng:** ${favs}`);
      }
      lines.push('');
    }

    lines.push('---');
    lines.push('## PHẦN 2: CHI TIẾT TẤT CẢ PHIẾU YÊU CẦU THIẾT KẾ');
    lines.push('');
    for (const b of state.briefs) {
      const comp = getCustomerCompanyOnly(b.customerId);
      const primaryCap = getBriefPrimaryCapRow(b);
      const dtInfo = getDesignTypeInfo(getRowCapColor(primaryCap, b.designType));
      lines.push(`### Phiếu ${b.code} (${b.revision || 'Rev. 01'}) — ${comp} — ${b.title}`);
      lines.push(`- **Khách hàng:** ${comp}`);
      if (b.projectName) lines.push(`- **Dự án / Công trình:** ${b.projectName}`);
      if (b.contactInfo) lines.push(`- **Người liên hệ trên phiếu:** ${b.contactInfo}`);
      lines.push(`- **Thiết bị:** ${b.title} — **Số lượng:** ${b.quantity || '—'} ${b.unit || 'bộ'}`);
      lines.push(`- **Phân loại thiết kế:** ${dtInfo.label}`);
      lines.push(`- **Trạng thái:** ${STATUS_MAP[b.status] || b.status} | **Ưu tiên:** ${PRIORITY_MAP[b.priority] || b.priority}`);
      lines.push(`- **Ngày lập:** ${formatDate(b.receivedDate)} | **Hạn bàn giao:** ${formatDate(b.deadline)}`);
      if (b.preparedBy) lines.push(`- **Kỹ sư phụ trách:** ${b.preparedBy}`);
      if (b.cadFolder) lines.push(`- **Đường dẫn thư mục bản vẽ CAD:** \`${b.cadFolder}\``);
      if (b.headerNote) lines.push(`- **Ghi chú thiết bị:** ${b.headerNote}`);
      lines.push('');
      lines.push('| Thông số | Giá trị yêu cầu | Lưu ý |');
      lines.push('| :--- | :--- | :--- |');
      for (const s of b.specs || []) {
        const mark = s.highlight ? ' *(Lưu ý)*' : '';
        lines.push(`| ${s.label || ''}${mark} | ${s.value || 'Chưa có thông tin'} | ${s.note || ''} |`);
      }
      if (b.description) {
        lines.push('');
        lines.push(`**Yêu cầu kỹ thuật bổ sung:** ${b.description}`);
      }
      if (b.driveLinks && b.driveLinks.length) {
        lines.push('');
        lines.push('**Tài liệu đính kèm Google Drive:**');
        for (const lk of b.driveLinks) lines.push(`- ${lk.name}: ${lk.url}`);
      }
      if (b.logs && b.logs.length) {
        lines.push('');
        lines.push('**Nhật ký trao đổi & Thông tin thiết kế:**');
        for (const lg of b.logs) {
          const tag = lg.type === 'design' ? '[Thiết kế]' : '[Trao đổi]';
          const pin = lg.pinned ? '[Ghim] ' : '';
          lines.push(`- ${pin}${tag} [${formatDateTime(lg.time)}] ${(lg.text || '').replace(/\n/g, '\n  ')}`);
        }
      }
      lines.push('');
    }

    const blob = new Blob(['\ufeff', lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    triggerDownload(blob, `HDesign_DesignBrief_NotebookLM_${dateStamp}.md`);
    closeModal('modalBackupExport');
    toast('Đã xuất file Markdown (.md) chuẩn cho NotebookLM!', 'success');
  }

  function handleExportNotebookPdf() {
    const p = state.companyProfile;
    const dateStamp = new Date().toISOString().slice(0, 10);

    const custHtml = state.customers
      .map((c) => {
        const habit = analyzeCustomerHabits(c.id);
        const favs = habit
          ? Object.values(habit.favoriteSpecs)
              .map((f) => `${f.label}: ${f.value}`)
              .join(' • ')
          : '';
        return `
          <tr>
            <td><strong>${esc(c.code)}</strong></td>
            <td><strong>${esc(c.company || c.name)}</strong><br/><span style="font-size:11px;color:#475569">${esc(c.name || '')} ${c.phone ? '• ' + esc(c.phone) : ''}</span></td>
            <td>${esc(c.industry || '—')}${c.address ? '<br/>' + esc(c.address) : ''}</td>
            <td>${habit ? `${habit.totalBriefs} phiếu (${habit.totalUnits} bộ)<br/><span style="font-size:11px">${esc(favs)}</span>` : 'Chưa có đơn'}</td>
          </tr>`;
      })
      .join('');

    const briefsHtml = state.briefs
      .map((b) => {
        const comp = getCustomerCompanyOnly(b.customerId);
        const rows = (b.specs || [])
          .map(
            (s) =>
              `<tr><td style="width:32%"><strong>- ${esc(s.label)}</strong></td><td style="width:34%;text-align:center">${esc(s.value || 'Chưa có')}</td><td style="width:34%">${esc(s.note || '')}</td></tr>`
          )
          .join('');
        return `
          <div style="page-break-inside:avoid;margin-bottom:14px;border:1px solid #94a3b8;padding:10px;border-radius:6px">
            <div style="display:flex;justify-content:space-between;border-bottom:1px solid #cbd5e1;padding-bottom:6px;margin-bottom:8px;font-size:12.5px">
              <div><strong>${esc(b.code)} (${esc(b.revision || 'Rev. 01')})</strong> — <strong>${esc(comp)}</strong>${b.projectName ? ` • Dự án: ${esc(b.projectName)}` : ''}</div>
              <div>Ngày: ${formatDate(b.receivedDate)} | Hạn: ${formatDate(b.deadline)}</div>
            </div>
            <div style="font-weight:700;font-size:13.5px;margin-bottom:6px">${esc(b.title)} — SL: ${esc(b.quantity || '—')} ${esc(b.unit || 'bộ')} (${esc(STATUS_MAP[b.status] || b.status)})</div>
            <table class="print-table" style="margin-bottom:6px">${rows}</table>
            ${b.description ? `<div style="font-size:11.5px;margin-top:4px"><strong>Ghi chú:</strong> ${esc(b.description)}</div>` : ''}
            ${b.cadFolder ? `<div style="font-size:11px;color:#334155;margin-top:3px"><strong>Thư mục CAD:</strong> ${esc(b.cadFolder)}</div>` : ''}
            ${b.driveLinks && b.driveLinks.length ? `<div style="font-size:11px;color:#1d4ed8;margin-top:3px"><strong>Link Drive:</strong> ${b.driveLinks.map((l) => `${esc(l.name)} (${esc(l.url)})`).join('; ')}</div>` : ''}
          </div>`;
      })
      .join('');

    $('#printArea').innerHTML = `
      <div class="print-header">
        <div>
          <h2 style="margin:0">HỒ SƠ TỔNG HỢP KHÁCH HÀNG &amp; YÊU CẦU THIẾT KẾ</h2>
          <div style="font-size:12px;color:#475569">${esc(p.name || 'H-Design — Design Information')} • Dữ liệu xuất ngày ${formatDate(dateStamp)}</div>
        </div>
        <div style="text-align:right;font-size:12px">
          <div>Khách hàng: <strong>${state.customers.length}</strong></div>
          <div>Phiếu yêu cầu: <strong>${state.briefs.length}</strong></div>
        </div>
      </div>

      <h3 style="margin:8px 0 6px;font-size:14px">1. Danh sách Khách hàng &amp; Thói quen đặt hàng</h3>
      <table class="print-table">
        <thead><tr><th>Mã KH</th><th>Khách hàng &amp; Liên hệ</th><th>Lĩnh vực / Địa chỉ</th><th>Thói quen đặt hàng</th></tr></thead>
        <tbody>${custHtml}</tbody>
      </table>

      <h3 style="margin:14px 0 8px;font-size:14px">2. Chi tiết tất cả Phiếu yêu cầu thiết kế</h3>
      ${briefsHtml}
    `;

    closeModal('modalBackupExport');
    setTimeout(() => window.print(), 160);
  }

  function handleExportFullBackupExcel() {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const custRows = state.customers
      .map((c, i) => {
        const habit = analyzeCustomerHabits(c.id);
        const favs = habit
          ? Object.values(habit.favoriteSpecs)
              .map((f) => `${f.label}: ${f.value}`)
              .join('; ')
          : '';
        return `
          <tr>
            <td style="border:1px solid #CBD5E1;padding:5px;text-align:center;">${i + 1}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;font-weight:bold;">${esc(c.code)}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;font-weight:bold;">${esc(c.company || '')}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;">${esc(c.name || '')}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;">${esc(c.phone || '')}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;">${esc(c.industry || '')}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;">${esc(c.address || '')}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;">${esc(favs)}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;">${esc(c.notes || '')}</td>
          </tr>`;
      })
      .join('');

    const briefRows = state.briefs
      .map((b, i) => {
        const { items } = getBriefProductSummaries(b);
        const qtyParts = [];
        items.forEach((it) => {
          if (it.caps && it.caps.length) {
            it.caps.forEach((c) => {
              const q = (c.qty || it.qty || '').trim();
              if (q) qtyParts.push(q);
            });
          } else if (it.qty) {
            qtyParts.push(it.qty);
          }
        });
        const qtyText = qtyParts.length ? qtyParts.join(' + ') : (b.quantity || '');
        const specStr = (b.specs || [])
          .map((s) =>
            s.isGroupHeader
              ? `[${s.label}${s.qty ? ' - SL: ' + s.qty : ''}]`
              : `${s.label}: ${s.value}${s.qty ? ' (SL: ' + s.qty + ')' : ''}${s.note ? ' (' + s.note + ')' : ''}`
          )
          .join(' | ');
        const linksStr = (b.driveLinks || []).map((l) => `${l.name}: ${l.url}`).join(' ; ');
        return `
          <tr>
            <td style="border:1px solid #CBD5E1;padding:5px;text-align:center;">${i + 1}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;font-weight:bold;color:#1D4ED8;">${esc(b.code)}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;text-align:center;">${formatDate(b.receivedDate)}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;font-weight:bold;">${esc(getCustomerCompanyOnly(b.customerId))}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;">${esc(b.projectName || '')}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;font-weight:bold;">${esc(b.title)}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;text-align:center;">${esc(qtyText)} ${esc(b.unit || '')}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;">${esc(specStr)}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;">${esc(b.description || '')}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;">${esc(b.cadFolder || '')}</td>
            <td style="border:1px solid #CBD5E1;padding:5px;">${esc(linksStr)}</td>
          </tr>`;
      })
      .join('');

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8" /></head>
      <body>
        <table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10pt;">
          <tr><td colspan="9" style="font-size:13pt;font-weight:bold;padding:8px;">1. DANH SÁCH KHÁCH HÀNG (${state.customers.length})</td></tr>
          <tr style="background:#E2E8F0;font-weight:bold;">
            <th style="border:1px solid #94A3B8;padding:6px;">STT</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Mã KH</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Công ty</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Người liên hệ</th>
            <th style="border:1px solid #94A3B8;padding:6px;">SĐT</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Lĩnh vực</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Địa chỉ</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Thói quen kỹ thuật</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Ghi chú</th>
          </tr>
          ${custRows}
        </table>
        <br/>
        <table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10pt;">
          <tr><td colspan="11" style="font-size:13pt;font-weight:bold;padding:8px;">2. TOÀN BỘ PHIẾU YÊU CẦU THIẾT KẾ (${state.briefs.length})</td></tr>
          <tr style="background:#E2E8F0;font-weight:bold;">
            <th style="border:1px solid #94A3B8;padding:6px;">STT</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Mã YC</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Ngày lập</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Khách hàng</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Dự án</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Thiết bị</th>
            <th style="border:1px solid #94A3B8;padding:6px;">SL</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Chi tiết thông số</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Ghi chú kỹ thuật</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Thư mục CAD</th>
            <th style="border:1px solid #94A3B8;padding:6px;">Link Google Drive</th>
          </tr>
          ${briefRows}
        </table>
      </body>
      </html>`;

    const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    triggerDownload(blob, `HDesign_DesignBrief_FullData_${dateStamp}.xls`);
    closeModal('modalBackupExport');
    toast('Đã xuất toàn bộ dữ liệu ra file Excel (.xls)!', 'success');
  }

  async function handleImportBackup(file) {
    if (!file) return;
    if (!confirm('Khôi phục sẽ thay thế toàn bộ dữ liệu hiện tại bằng dữ liệu trong file sao lưu. Tiếp tục?')) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      await QLKHDB.importAll(json);
      await reloadData();
      toast('Đã khôi phục dữ liệu thành công!', 'success');
    } catch (err) {
      toast('Lỗi khôi phục: ' + err.message, 'error');
    }
  }

  // ==================== EVENT LISTENERS ====================
  function bindEvents() {
    $$('.nav-item[data-view]').forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.view)));
    $('#btnOpenCompanyProfile').onclick = openCompanyProfileModal;
    $('#formCompanyProfile').addEventListener('submit', handleSaveCompanyProfile);
    $('#btnCloudSync').onclick = openCloudSyncModal;
    $('#formCloudSync').addEventListener('submit', handleSaveCloudConfig);
    $('#btnCloudPull').onclick = () => cloudPullData(false);
    $('#btnCloudPush').onclick = () => cloudPushData(false);

    window.addEventListener('offline', () => {
      if (state.cloudConfig && state.cloudConfig.url) {
        setCloudUiState('offline', 'Mất kết nối mạng', 'Đang lưu tạm trên máy');
      }
    });
    window.addEventListener('online', () => {
      if (state.cloudConfig && state.cloudConfig.url) {
        cloudPushData(true);
      }
    });

    document.addEventListener('click', (e) => {
      const goto = e.target.closest('[data-goto]');
      if (goto) switchView(goto.dataset.goto);

      const closeBtn = e.target.closest('[data-close]');
      if (closeBtn) closeModal(closeBtn.dataset.close);

      const newBriefFor = e.target.closest('[data-new-brief-for]');
      if (newBriefFor) {
        e.stopPropagation();
        openBriefForm(null, newBriefFor.dataset.newBriefFor);
        return;
      }

      const expProjBtn = e.target.closest('[data-export-project-excel]');
      if (expProjBtn) {
        exportProjectToExcel(expProjBtn.dataset.exportProjectExcel);
        return;
      }

      const addToProjBtn = e.target.closest('[data-add-brief-to-project]');
      if (addToProjBtn) {
        const g = buildProjectGroups().find((x) => x.key === addToProjBtn.dataset.addBriefToProject);
        if (g) openBriefForm(null, g.customerId, null, g.projectName);
        return;
      }

      const reuseBtn = e.target.closest('[data-reuse-brief]');
      if (reuseBtn) {
        e.stopPropagation();
        const orig = state.briefs.find((x) => x.id === reuseBtn.dataset.reuseBrief);
        if (orig) openBriefForm(orig, '', 'da_co');
        return;
      }

      const cloneEditBtn = e.target.closest('[data-clone-edit-brief]');
      if (cloneEditBtn) {
        e.stopPropagation();
        const orig = state.briefs.find((x) => x.id === cloneEditBtn.dataset.cloneEditBrief);
        if (orig) openBriefForm(orig, '', 'thiet_ke');
        return;
      }

      const openBrief = e.target.closest('[data-open-brief]');
      if (openBrief) {
        openBriefDetail(openBrief.dataset.openBrief);
        return;
      }

      const openCust = e.target.closest('[data-open-customer]');
      if (openCust) {
        openCustomerDetail(openCust.dataset.openCustomer);
        return;
      }

      const toggleHum = e.target.closest('[data-toggle-hum-info]');
      if (toggleHum) {
        const idx = toggleHum.dataset.toggleHumInfo;
        const pop = document.querySelector(`.hum-popover[data-humidity-hint-idx="${idx}"]`);
        const wasOpen = pop && pop.classList.contains('open');
        $$('.hum-popover.open').forEach((p) => p.classList.remove('open'));
        $$('.hum-info-btn.active').forEach((b) => b.classList.remove('active'));
        if (pop && !wasOpen) {
          refreshHumidityHints();
          const rect = toggleHum.getBoundingClientRect();
          const popW = 252;
          const left = Math.max(10, Math.min(rect.right - popW, window.innerWidth - popW - 10));
          const spaceBelow = window.innerHeight - rect.bottom;
          pop.style.left = `${left}px`;
          if (spaceBelow < 185 && rect.top > 185) {
            pop.style.top = `${rect.top - 175}px`;
          } else {
            pop.style.top = `${rect.bottom + 6}px`;
          }
          pop.classList.add('open');
          toggleHum.classList.add('active');
        }
        return;
      }

      const toggleTube = e.target.closest('[data-toggle-tube-info]');
      if (toggleTube) {
        const idx = Number(toggleTube.dataset.toggleTubeInfo);
        const pop = document.querySelector(`.hum-popover[data-tube-hint-idx="${idx}"]`);
        const wasOpen = pop && pop.classList.contains('open');
        $$('.hum-popover.open').forEach((p) => p.classList.remove('open'));
        $$('.hum-info-btn.active').forEach((b) => b.classList.remove('active'));
        if (pop && !wasOpen) {
          const rect = toggleTube.getBoundingClientRect();
          const popW = Math.min(330, window.innerWidth - 20);
          const popH = 265;
          const left = Math.max(10, Math.min(rect.right - popW, window.innerWidth - popW - 10));
          const spaceBelow = window.innerHeight - rect.bottom;
          pop.style.left = `${left}px`;
          if (spaceBelow < popH && rect.top > popH) {
            pop.style.top = `${Math.max(10, rect.top - popH)}px`;
          } else {
            pop.style.top = `${Math.min(rect.bottom + 6, Math.max(10, window.innerHeight - popH - 10))}px`;
          }
          pop.classList.add('open');
          toggleTube.classList.add('active');
        }
        return;
      }

      const toggleFins = e.target.closest('[data-toggle-fins-info]');
      if (toggleFins) {
        const idx = Number(toggleFins.dataset.toggleFinsInfo);
        const pop = document.querySelector(`.hum-popover[data-fins-hint-idx="${idx}"]`);
        const wasOpen = pop && pop.classList.contains('open');
        $$('.hum-popover.open').forEach((p) => p.classList.remove('open'));
        $$('.hum-info-btn.active').forEach((b) => b.classList.remove('active'));
        if (pop && !wasOpen) {
          const grpKey = detectFinsGroupForRow(idx);
          pop.querySelectorAll('[data-fins-tab]').forEach((t) => {
            t.classList.toggle('active', t.dataset.finsGroup === grpKey);
          });
          const tb = pop.querySelector(`[data-fins-tbody="${idx}"]`);
          if (tb) tb.innerHTML = buildFinsCoilTableBodyHtml(grpKey);

          const rect = toggleFins.getBoundingClientRect();
          const popW = Math.min(410, window.innerWidth - 20);
          const popH = 380;
          const left = Math.max(10, Math.min(rect.right - popW, window.innerWidth - popW - 10));
          const spaceBelow = window.innerHeight - rect.bottom;
          pop.style.left = `${left}px`;
          if (spaceBelow < popH && rect.top > popH) {
            pop.style.top = `${Math.max(10, rect.top - popH)}px`;
          } else {
            pop.style.top = `${Math.min(rect.bottom + 6, Math.max(10, window.innerHeight - popH - 10))}px`;
          }
          pop.classList.add('open');
          toggleFins.classList.add('active');
        }
        return;
      }

      const finsTab = e.target.closest('[data-fins-tab]');
      if (finsTab) {
        const idx = Number(finsTab.dataset.finsTab);
        const grpKey = finsTab.dataset.finsGroup || 'd16_45';
        const pop = finsTab.closest('.fins-ref-popover');
        if (pop) {
          pop.querySelectorAll('[data-fins-tab]').forEach((t) => {
            t.classList.toggle('active', t.dataset.finsGroup === grpKey);
          });
          const tb = pop.querySelector(`[data-fins-tbody="${idx}"]`);
          if (tb) tb.innerHTML = buildFinsCoilTableBodyHtml(grpKey);
        }
        return;
      }

      const toggleFan = e.target.closest('[data-toggle-fan-info]');
      if (toggleFan) {
        const idx = Number(toggleFan.dataset.toggleFanInfo);
        const pop = document.querySelector(`.hum-popover[data-fan-hint-idx="${idx}"]`);
        const wasOpen = pop && pop.classList.contains('open');
        $$('.hum-popover.open').forEach((p) => p.classList.remove('open'));
        $$('.hum-info-btn.active').forEach((b) => b.classList.remove('active'));
        if (pop && !wasOpen) {
          const brand = detectFanCatalogBrand(state.formSpecs[idx] ? state.formSpecs[idx].value : '');
          const pa = brand === 'kruger' ? 150 : 40;
          pop.dataset.fanBrand = brand;
          pop.dataset.fanPa = String(pa);
          pop.querySelectorAll('[data-fan-tab]').forEach((t) => {
            t.classList.toggle('active', t.dataset.fanBrand === brand);
          });
          const paBar = pop.querySelector(`[data-fan-pa-bar="${idx}"]`);
          if (paBar) paBar.innerHTML = buildFanPaBarHtml(idx, brand, pa);
          const listEl = pop.querySelector(`[data-fan-list="${idx}"]`);
          if (listEl) listEl.innerHTML = buildFanCatalogListHtml(idx, brand, pa);

          const rect = toggleFan.getBoundingClientRect();
          const popW = Math.min(440, window.innerWidth - 20);
          const popH = 440;
          const left = Math.max(10, Math.min(rect.right - popW, window.innerWidth - popW - 10));
          const spaceBelow = window.innerHeight - rect.bottom;
          pop.style.left = `${left}px`;
          if (spaceBelow < popH && rect.top > popH) {
            pop.style.top = `${Math.max(10, rect.top - popH)}px`;
          } else {
            pop.style.top = `${Math.min(rect.bottom + 6, Math.max(10, window.innerHeight - popH - 10))}px`;
          }
          pop.classList.add('open');
          toggleFan.classList.add('active');
        }
        return;
      }

      const fanTab = e.target.closest('[data-fan-tab]');
      if (fanTab) {
        const idx = Number(fanTab.dataset.fanTab);
        const brand = fanTab.dataset.fanBrand || 'za';
        const pop = fanTab.closest('.fan-catalog-popover');
        if (pop) {
          const pa = brand === 'kruger' ? 150 : 40;
          pop.dataset.fanBrand = brand;
          pop.dataset.fanPa = String(pa);
          pop.querySelectorAll('[data-fan-tab]').forEach((t) => {
            t.classList.toggle('active', t.dataset.fanBrand === brand);
          });
          const paBar = pop.querySelector(`[data-fan-pa-bar="${idx}"]`);
          if (paBar) paBar.innerHTML = buildFanPaBarHtml(idx, brand, pa);
          const listEl = pop.querySelector(`[data-fan-list="${idx}"]`);
          if (listEl) listEl.innerHTML = buildFanCatalogListHtml(idx, brand, pa);
        }
        return;
      }

      const fanPaBtn = e.target.closest('[data-fan-pa]');
      if (fanPaBtn) {
        const idx = Number(fanPaBtn.dataset.fanPa);
        const pa = Number(fanPaBtn.dataset.paVal);
        const pop = fanPaBtn.closest('.fan-catalog-popover');
        if (pop) {
          const brand = pop.dataset.fanBrand || 'za';
          pop.dataset.fanPa = String(pa);
          pop.querySelectorAll('[data-fan-pa]').forEach((b) => {
            b.classList.toggle('active', Number(b.dataset.paVal) === pa);
          });
          const listEl = pop.querySelector(`[data-fan-list="${idx}"]`);
          if (listEl) listEl.innerHTML = buildFanCatalogListHtml(idx, brand, pa);
        }
        return;
      }

      const pickFan = e.target.closest('[data-pick-fan]');
      if (pickFan) {
        const idx = Number(pickFan.dataset.pickFan);
        const val = pickFan.dataset.fanVal || '';
        const noteSuggestion = pickFan.dataset.fanNote || '';
        if (state.formSpecs[idx]) {
          state.formSpecs[idx].value = val;
          const inp = document.querySelector(`#specRowsBody input[data-spec-field="value"][data-spec-idx="${idx}"]`);
          if (inp) {
            inp.value = val;
            inp.classList.remove('field-invalid');
          }
          const noteInp = document.querySelector(`#specRowsBody input[data-spec-field="note"][data-spec-idx="${idx}"]`);
          if (noteSuggestion && !(state.formSpecs[idx].note || '').trim()) {
            state.formSpecs[idx].note = noteSuggestion;
            if (noteInp) noteInp.value = noteSuggestion;
          }
          const tr = document.querySelector(`#specRowsBody tr[data-spec-row-idx="${idx}"]`);
          if (tr) {
            const isMissing = !(state.formSpecs[idx].label || '').trim() || !val.trim();
            tr.classList.toggle('row-missing', isMissing);
          }
          updateFormCompletenessIndicator(false);
        }
        $$('.hum-popover.open').forEach((p) => p.classList.remove('open'));
        $$('.hum-info-btn.active').forEach((b) => b.classList.remove('active'));
        return;
      }

      const toggleAir = e.target.closest('[data-toggle-air-info]');
      if (toggleAir) {
        const idx = Number(toggleAir.dataset.toggleAirInfo);
        const pop = document.querySelector(`.hum-popover[data-air-hint-idx="${idx}"]`);
        const wasOpen = pop && pop.classList.contains('open');
        $$('.hum-popover.open').forEach((p) => p.classList.remove('open'));
        $$('.hum-info-btn.active').forEach((b) => b.classList.remove('active'));
        if (pop && !wasOpen) {
          const brand = getFanBrandForRow(idx);
          const targetNum = parsePositiveNumber(state.formSpecs[idx] ? state.formSpecs[idx].value : '');
          pop.querySelectorAll('[data-air-tab]').forEach((t) => {
            t.classList.toggle('active', t.dataset.airBrand === brand);
          });
          const tb = pop.querySelector(`[data-air-tbody="${idx}"]`);
          if (tb) tb.innerHTML = buildAirThrowTableBodyHtml(idx, brand, targetNum);

          const rect = toggleAir.getBoundingClientRect();
          const popW = Math.min(356, window.innerWidth - 20);
          const popH = 390;
          const left = Math.max(10, Math.min(rect.right - popW, window.innerWidth - popW - 10));
          const spaceBelow = window.innerHeight - rect.bottom;
          pop.style.left = `${left}px`;
          if (spaceBelow < popH && rect.top > popH) {
            pop.style.top = `${Math.max(10, rect.top - popH)}px`;
          } else {
            pop.style.top = `${Math.min(rect.bottom + 6, Math.max(10, window.innerHeight - popH - 10))}px`;
          }
          pop.classList.add('open');
          toggleAir.classList.add('active');
        }
        return;
      }

      const airTab = e.target.closest('[data-air-tab]');
      if (airTab) {
        const idx = Number(airTab.dataset.airTab);
        const brand = airTab.dataset.airBrand || 'maer';
        const pop = airTab.closest('.air-throw-popover');
        if (pop) {
          pop.querySelectorAll('[data-air-tab]').forEach((t) => {
            t.classList.toggle('active', t.dataset.airBrand === brand);
          });
          const targetNum = parsePositiveNumber(state.formSpecs[idx] ? state.formSpecs[idx].value : '');
          const tb = pop.querySelector(`[data-air-tbody="${idx}"]`);
          if (tb) tb.innerHTML = buildAirThrowTableBodyHtml(idx, brand, targetNum);
        }
        return;
      }

      const pickAir = e.target.closest('[data-pick-air]');
      if (pickAir) {
        const idx = Number(pickAir.dataset.pickAir);
        const val = pickAir.dataset.airVal || '';
        const noteSuggestion = pickAir.dataset.airNote || '';
        if (state.formSpecs[idx]) {
          state.formSpecs[idx].value = val;
          const inp = document.querySelector(`#specRowsBody input[data-spec-field="value"][data-spec-idx="${idx}"]`);
          if (inp) {
            inp.value = val;
            inp.classList.remove('field-invalid');
          }
          const noteInp = document.querySelector(`#specRowsBody input[data-spec-field="note"][data-spec-idx="${idx}"]`);
          if (noteSuggestion && !(state.formSpecs[idx].note || '').trim()) {
            state.formSpecs[idx].note = noteSuggestion;
            if (noteInp) noteInp.value = noteSuggestion;
          }
          const tr = document.querySelector(`#specRowsBody tr[data-spec-row-idx="${idx}"]`);
          if (tr) {
            const isMissing = !(state.formSpecs[idx].label || '').trim() || !val.trim();
            tr.classList.toggle('row-missing', isMissing);
          }
          updateFormCompletenessIndicator(false);
        }
        $$('.hum-popover.open').forEach((p) => p.classList.remove('open'));
        $$('.hum-info-btn.active').forEach((b) => b.classList.remove('active'));
        return;
      }

      const toggleBuf = e.target.closest('[data-toggle-buf-info]');
      if (toggleBuf) {
        const idx = toggleBuf.dataset.toggleBufInfo;
        const pop = document.querySelector(`.hum-popover[data-buf-hint-idx="${idx}"]`);
        const wasOpen = pop && pop.classList.contains('open');
        $$('.hum-popover.open').forEach((p) => p.classList.remove('open'));
        $$('.hum-info-btn.active').forEach((b) => b.classList.remove('active'));
        if (pop && !wasOpen) {
          const rect = toggleBuf.getBoundingClientRect();
          const popW = 268;
          const left = Math.max(10, Math.min(rect.right - popW, window.innerWidth - popW - 10));
          const spaceBelow = window.innerHeight - rect.bottom;
          pop.style.left = `${left}px`;
          if (spaceBelow < 150 && rect.top > 150) {
            pop.style.top = `${rect.top - 135}px`;
          } else {
            pop.style.top = `${rect.bottom + 6}px`;
          }
          pop.classList.add('open');
          toggleBuf.classList.add('active');
        }
        return;
      }

      const pickBuf = e.target.closest('[data-pick-buf]');
      if (pickBuf) {
        const idx = Number(pickBuf.dataset.pickBuf);
        const val = pickBuf.dataset.bufVal || '';
        const noteSuggestion = pickBuf.dataset.bufNote || '';
        if (state.formSpecs[idx]) {
          state.formSpecs[idx].value = val;
          const inp = document.querySelector(`#specRowsBody input[data-spec-field="value"][data-spec-idx="${idx}"]`);
          if (inp) {
            inp.value = val;
            inp.classList.remove('field-invalid');
          }
          const noteInp = document.querySelector(`#specRowsBody input[data-spec-field="note"][data-spec-idx="${idx}"]`);
          if (noteSuggestion && !(state.formSpecs[idx].note || '').trim()) {
            state.formSpecs[idx].note = noteSuggestion;
            if (noteInp) noteInp.value = noteSuggestion;
          } else if (!noteSuggestion && (state.formSpecs[idx].note || '').trim() === 'Thiết kế khe lá thưa') {
            state.formSpecs[idx].note = '';
            if (noteInp) noteInp.value = '';
          }
          const tr = document.querySelector(`#specRowsBody tr[data-spec-row-idx="${idx}"]`);
          if (tr) {
            const isMissing = !(state.formSpecs[idx].label || '').trim() || !val.trim();
            tr.classList.toggle('row-missing', isMissing);
          }
          updateFormCompletenessIndicator(false);
        }
        $$('.hum-popover.open').forEach((p) => p.classList.remove('open'));
        $$('.hum-info-btn.active').forEach((b) => b.classList.remove('active'));
        return;
      }

      const pickHum = e.target.closest('[data-pick-humidity]');
      if (pickHum) {
        const idx = Number(pickHum.dataset.pickHumidity);
        const val = pickHum.dataset.humVal || '';
        if (state.formSpecs[idx]) {
          state.formSpecs[idx].value = val;
          const inp = document.querySelector(`#specRowsBody input[data-spec-field="value"][data-spec-idx="${idx}"]`);
          if (inp) {
            inp.value = val;
            inp.classList.remove('field-invalid');
          }
          const tr = document.querySelector(`#specRowsBody tr[data-spec-row-idx="${idx}"]`);
          if (tr) {
            const isMissing = !(state.formSpecs[idx].label || '').trim() || !val.trim();
            tr.classList.toggle('row-missing', isMissing);
          }
          updateFormCompletenessIndicator(false);
        }
        $$('.hum-popover.open').forEach((p) => p.classList.remove('open'));
        $$('.hum-info-btn.active').forEach((b) => b.classList.remove('active'));
        return;
      }

      if (!e.target.closest('.hum-popover')) {
        $$('.hum-popover.open').forEach((p) => p.classList.remove('open'));
        $$('.hum-info-btn.active').forEach((b) => b.classList.remove('active'));
      }

      const rmSpec = e.target.closest('[data-remove-spec-row]');
      if (rmSpec) {
        state.formSpecs.splice(Number(rmSpec.dataset.removeSpecRow), 1);
        renderSpecEditorRows();
        renderOptionalSpecsChips();
        updateFormCompletenessIndicator(false);
        return;
      }

      const moveUp = e.target.closest('[data-move-spec-up]');
      if (moveUp) {
        const i = Number(moveUp.dataset.moveSpecUp);
        if (i > 0) {
          [state.formSpecs[i - 1], state.formSpecs[i]] = [state.formSpecs[i], state.formSpecs[i - 1]];
          renderSpecEditorRows();
        }
        return;
      }

      const moveDown = e.target.closest('[data-move-spec-down]');
      if (moveDown) {
        const i = Number(moveDown.dataset.moveSpecDown);
        if (i < state.formSpecs.length - 1) {
          [state.formSpecs[i], state.formSpecs[i + 1]] = [state.formSpecs[i + 1], state.formSpecs[i]];
          renderSpecEditorRows();
        }
        return;
      }

      const copyRow = e.target.closest('[data-copy-spec-row]');
      if (copyRow) {
        const i = Number(copyRow.dataset.copySpecRow);
        if (state.formSpecs[i]) {
          const cloned = { ...state.formSpecs[i] };
          delete cloned.isPrimaryQtyRow;
          state.formSpecs.splice(i + 1, 0, cloned);
          renderSpecEditorRows();
          updateFormCompletenessIndicator(false);
          toast('Đã copy dòng thông số', 'success');
        }
        return;
      }

      const copyGroup = e.target.closest('[data-copy-spec-group]');
      if (copyGroup) {
        const startIdx = Number(copyGroup.dataset.copySpecGroup);
        if (state.formSpecs[startIdx] && state.formSpecs[startIdx].isGroupHeader) {
          let endIdx = startIdx + 1;
          while (endIdx < state.formSpecs.length && !state.formSpecs[endIdx].isGroupHeader) {
            endIdx++;
          }
          const clonedBlock = state.formSpecs.slice(startIdx, endIdx).map((r) => {
            const c = { ...r };
            delete c.isPrimaryQtyRow;
            return c;
          });
          state.formSpecs.splice(endIdx, 0, ...clonedBlock);
          renderSpecEditorRows();
          updateFormCompletenessIndicator(false);
          toast(`Đã copy nhóm "${state.formSpecs[startIdx].label || 'Sản phẩm'}" (${clonedBlock.length} dòng)`, 'success');
        }
        return;
      }

      const pickOpt = e.target.closest('[data-pick-opt-spec]');
      if (pickOpt) {
        const opt = state.optionalSpecs[Number(pickOpt.dataset.pickOptSpec)];
        if (opt) {
          const existingIdx = state.formSpecs.findIndex(
            (s) => (s.label || '').trim().toLowerCase() === (opt.label || '').trim().toLowerCase()
          );
          if (existingIdx >= 0) {
            state.formSpecs.splice(existingIdx, 1);
          } else {
            state.formSpecs.push({
              key: opt.key || QLKHDB.uid('spec'),
              label: opt.label,
              value: '',
              note: '',
              placeholder: opt.placeholder || 'Nhập giá trị...',
              highlight: false,
              datalist: '',
            });
          }
          renderSpecEditorRows();
          renderOptionalSpecsChips();
          updateFormCompletenessIndicator(false);
        }
        return;
      }

      const rmCheck = e.target.closest('[data-remove-form-check]');
      if (rmCheck) {
        state.formChecklist.splice(Number(rmCheck.dataset.removeFormCheck), 1);
        renderFormChecklist();
        return;
      }

      const rmDriveLink = e.target.closest('[data-remove-drive-link]');
      if (rmDriveLink) {
        state.formDriveLinks.splice(Number(rmDriveLink.dataset.removeDriveLink), 1);
        renderFormDriveLinks();
        return;
      }

      const cpDriveLink = e.target.closest('[data-copy-drive-link]');
      if (cpDriveLink) {
        const url = cpDriveLink.dataset.copyDriveLink;
        navigator.clipboard
          ? navigator.clipboard.writeText(url).then(() => toast('Đã copy link Google Drive!', 'success'))
          : prompt('Copy link Google Drive:', url);
        return;
      }
    });

    // Live sync spec table & completeness check
    document.addEventListener('input', (e) => {
      if (e.target.matches('[data-spec-refcode]')) {
        const idx = Number(e.target.dataset.specRefcode);
        if (state.formSpecs[idx]) {
          state.formSpecs[idx].refDesignCode = e.target.value;
          e.target.classList.remove('field-invalid');
          const tr = e.target.closest('tr');
          if (tr) {
            const s = state.formSpecs[idx];
            const isMissing = !(s.label || '').trim() || !(s.value || '').trim() || (s.capColor === 'da_co' && !(s.refDesignCode || '').trim());
            tr.classList.toggle('row-missing', isMissing);
            tr.classList.toggle(`row-cap-${getRowCapColor(s)}`, !isMissing);
          }
          updateFormCompletenessIndicator(false);
        }
      } else if (e.target.matches('[data-spec-field]')) {
        const idx = Number(e.target.dataset.specIdx);
        const field = e.target.dataset.specField;
        if (state.formSpecs[idx]) {
          state.formSpecs[idx][field] = e.target.value;
          e.target.classList.remove('field-invalid');
          if (field === 'qty' && isCapacitySpecRow(state.formSpecs[idx])) {
            const firstCapIdx = state.formSpecs.findIndex((x) => isCapacitySpecRow(x));
            if (idx === firstCapIdx) $('#briefQty').value = e.target.value;
          }
          const tr = e.target.closest('tr');
          if (tr) {
            const s = state.formSpecs[idx];
            if (s.isGroupHeader) {
              const isMissing = !(s.label || '').trim();
              tr.classList.toggle('row-missing', isMissing);
              tr.classList.toggle('row-group-header', !isMissing);
            } else {
              const isCap = isCapacitySpecRow(s);
              const capCol = getRowCapColor(s);
              const isMissing = !(s.label || '').trim() || !(s.value || '').trim();
              tr.classList.toggle('row-missing', isMissing);
              if (isCap) {
                tr.classList.remove('row-cap-da_co', 'row-cap-thiet_ke', 'row-cap-dac_biet');
                if (!isMissing) tr.classList.add(`row-cap-${capCol}`);
              } else {
                if (field === 'value' && state.formCloneBaseline && idx < state.formCloneBaseline.length) {
                  const changed = (s.value || '').trim() !== state.formCloneBaseline[idx];
                  s.highlight = changed;
                  const cb = tr.querySelector('[data-spec-highlight]');
                  if (cb) cb.checked = changed;
                }
                tr.classList.toggle('row-highlight', !isMissing && Boolean(s.highlight));
              }
            }
          }
          if (field === 'value' && isTempSpecRow(s)) {
            refreshHumidityHints();
          }
          if (field === 'value' && isBufferRoomSpecRow(s)) {
            const vLow = (s.value || '').trim().toLowerCase();
            const noteInp = tr && tr.querySelector('[data-spec-field="note"]');
            if ((vLow === 'không' || vLow === 'khong' || vLow === 'ko' || vLow === 'no') && !(s.note || '').trim()) {
              s.note = 'Thiết kế khe lá thưa';
              if (noteInp) noteInp.value = s.note;
            } else if ((vLow === 'có' || vLow === 'co' || vLow === 'yes') && (s.note || '').trim() === 'Thiết kế khe lá thưa') {
              s.note = '';
              if (noteInp) noteInp.value = '';
            }
          }
          if (field === 'value' || field === 'label') {
            refreshWaterGlycolWarning();
          }
          updateFormCompletenessIndicator(false);
        }
      } else if (e.target.matches('#briefQty')) {
        e.target.classList.remove('field-invalid');
        const firstCapIdx = state.formSpecs.findIndex((x) => isCapacitySpecRow(x));
        if (firstCapIdx >= 0) {
          state.formSpecs[firstCapIdx].qty = e.target.value;
          const qtyInp = document.querySelector(`#specRowsBody input[data-spec-field="qty"][data-spec-idx="${firstCapIdx}"]`);
          if (qtyInp) qtyInp.value = e.target.value;
        }
        updateFormCompletenessIndicator(false);
      } else if (e.target.matches('#briefTitle')) {
        e.target.classList.remove('field-invalid');
        syncRoomSizeRowForEquipType();
        updateFormCompletenessIndicator(false);
      } else if (e.target.closest('#formBrief')) {
        e.target.classList.remove('field-invalid');
        updateFormCompletenessIndicator(false);
      }
    });

    document.addEventListener('change', async (e) => {
      if (e.target.matches('[data-inline-contact]')) {
        const bid = e.target.dataset.inlineContact;
        const b = state.briefs.find((x) => x.id === bid);
        if (b) {
          b.contactInfo = e.target.value.trim();
          b.updatedAt = new Date().toISOString();
          await QLKHDB.saveBrief(b);
          refreshSmartSuggestions();
          scheduleCloudPush();
          toast('Đã lưu thông tin người liên hệ', 'success');
        }
        return;
      }
      if (e.target.matches('[data-spec-capcolor]')) {
        const idx = Number(e.target.dataset.specCapcolor);
        if (state.formSpecs[idx]) {
          state.formSpecs[idx].capColor = e.target.value;
          renderSpecEditorRows();
          updateFormCompletenessIndicator(false);
        }
        return;
      }
      if (e.target.matches('#briefTemplate')) {
        const tplId = e.target.value;
        const tpl = QLKHDB.PRODUCT_TEMPLATES[tplId];
        if (tpl) {
          const hasFilled = state.formSpecs.some((s) => (s.value || '').trim() !== '');
          if (!hasFilled || confirm(`Đổi sang mẫu "${tpl.name}" sẽ thay đổi danh sách dòng thông số mặc định. Tiếp tục?`)) {
            state.formSpecs = tpl.specs.map((s) => ({ ...s }));
            const titleInput = $('#briefTitle');
            if (titleInput) {
              titleInput.value = tpl.defaultTitle || (tpl.equipSuggestions && tpl.equipSuggestions[0]) || '';
              titleInput.classList.remove('field-invalid');
            }
            applyEquipSuggestionsForTemplate(tplId);
            renderSpecEditorRows();
            renderOptionalSpecsChips();
            updateFormCompletenessIndicator(false);
          }
        }
        return;
      }
      if (e.target.matches('#briefCustomerId, #briefReceivedDate, #briefDeadline')) {
        e.target.classList.remove('field-invalid');
        if (e.target.matches('#briefCustomerId')) updateCustomerHabitBanner();
        if (e.target.matches('#briefReceivedDate')) {
          const dlInput = $('#briefDeadline');
          if (dlInput && (!dlInput.value || dlInput.dataset.autoSynced === '1')) {
            dlInput.value = addDaysToDateStr(e.target.value, 1);
            dlInput.classList.remove('field-invalid');
          }
        }
        if (e.target.matches('#briefDeadline')) {
          e.target.dataset.autoSynced = e.target.value ? '0' : '1';
        }
        updateFormCompletenessIndicator(false);
      }
      if (e.target.matches('[data-spec-highlight]')) {
        const idx = Number(e.target.dataset.specHighlight);
        if (state.formSpecs[idx]) {
          state.formSpecs[idx].highlight = e.target.checked;
          renderSpecEditorRows();
        }
      }
      if (e.target.matches('[data-toggle-form-check]')) {
        const idx = Number(e.target.dataset.toggleFormCheck);
        if (state.formChecklist[idx]) {
          state.formChecklist[idx].done = e.target.checked;
          renderFormChecklist();
        }
      }
      if (e.target.matches('[data-toggle-detail-check]')) {
        const idx = Number(e.target.dataset.toggleDetailCheck);
        const b = state.briefs.find((x) => x.id === state.activeDetailBriefId);
        if (b && b.checklist && b.checklist[idx]) {
          b.checklist[idx].done = e.target.checked;
          b.updatedAt = new Date().toISOString();
          await QLKHDB.saveBrief(b);
          await reloadData();
          openBriefDetail(b.id);
        }
      }
    });

    $('#btnToggleOptionalSpecs').onclick = () => {
      $('#optionalSpecsDrawer').classList.toggle('open');
      renderOptionalSpecsChips();
    };

    const addCustomOptionalSpec = async () => {
      const label = ($('#inputCustomOptionalSpec').value || '').trim();
      if (!label) return;
      const existsInLib = state.optionalSpecs.some((x) => x.label.toLowerCase() === label.toLowerCase());
      const newOpt = { key: QLKHDB.uid('opt'), label, placeholder: 'Nhập giá trị...' };
      if (!existsInLib) {
        state.optionalSpecs.push(newOpt);
        await QLKHDB.saveOptionalSpecs(state.optionalSpecs);
      }
      const existsInTable = state.formSpecs.some((s) => (s.label || '').trim().toLowerCase() === label.toLowerCase());
      if (!existsInTable) {
        state.formSpecs.push({
          key: newOpt.key,
          label,
          value: '',
          note: '',
          placeholder: 'Nhập giá trị...',
          highlight: false,
          datalist: '',
        });
      }
      $('#inputCustomOptionalSpec').value = '';
      renderOptionalSpecsChips();
      renderSpecEditorRows();
      updateFormCompletenessIndicator(false);
      toast(`Đã lưu và thêm thông số "${label}" vào bảng`, 'success');
    };
    $('#btnSaveCustomOptionalSpec').onclick = addCustomOptionalSpec;
    $('#inputCustomOptionalSpec').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCustomOptionalSpec();
      }
    });

    $('#btnAddGroupRow').onclick = () => {
      state.formSpecs.push({
        key: QLKHDB.uid('grp'),
        isGroupHeader: true,
        label: '',
        value: '',
        qty: '',
        note: '',
        highlight: false,
      });
      renderSpecEditorRows();
      updateFormCompletenessIndicator(false);
    };

    $('#btnAddSpecRow').onclick = () => {
      state.formSpecs.push({
        key: QLKHDB.uid('spec'),
        label: '',
        value: '',
        note: '',
        highlight: false,
        datalist: '',
      });
      renderSpecEditorRows();
      updateFormCompletenessIndicator(false);
    };

    // Drag & Drop reordering for Specification rows
    let dragSpecFromIdx = null;
    const specBody = $('#specRowsBody');

    specBody.addEventListener('mousedown', (e) => {
      const handle = e.target.closest('.spec-drag-handle');
      const tr = e.target.closest('tr[data-spec-row-idx]');
      if (tr) tr.draggable = Boolean(handle);
    });

    specBody.addEventListener('dragstart', (e) => {
      const tr = e.target.closest('tr[data-spec-row-idx]');
      if (!tr || !tr.draggable) {
        e.preventDefault();
        return;
      }
      dragSpecFromIdx = Number(tr.dataset.specRowIdx);
      tr.classList.add('spec-row-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(dragSpecFromIdx));
    });

    specBody.addEventListener('dragover', (e) => {
      if (dragSpecFromIdx === null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const targetTr = e.target.closest('tr[data-spec-row-idx]');
      $$('#specRowsBody tr').forEach((r) => r.classList.remove('spec-drop-above', 'spec-drop-below'));
      if (!targetTr || Number(targetTr.dataset.specRowIdx) === dragSpecFromIdx) return;
      const rect = targetTr.getBoundingClientRect();
      const isUpperHalf = e.clientY < rect.top + rect.height / 2;
      targetTr.classList.add(isUpperHalf ? 'spec-drop-above' : 'spec-drop-below');
    });

    specBody.addEventListener('dragleave', (e) => {
      if (!specBody.contains(e.relatedTarget)) {
        $$('#specRowsBody tr').forEach((r) => r.classList.remove('spec-drop-above', 'spec-drop-below'));
      }
    });

    specBody.addEventListener('drop', (e) => {
      if (dragSpecFromIdx === null) return;
      e.preventDefault();
      const targetTr = e.target.closest('tr[data-spec-row-idx]');
      $$('#specRowsBody tr').forEach((r) => r.classList.remove('spec-drop-above', 'spec-drop-below', 'spec-row-dragging'));
      if (!targetTr) {
        dragSpecFromIdx = null;
        return;
      }
      const targetIdx = Number(targetTr.dataset.specRowIdx);
      if (targetIdx !== dragSpecFromIdx) {
        const rect = targetTr.getBoundingClientRect();
        const insertAfter = e.clientY >= rect.top + rect.height / 2;
        const [moved] = state.formSpecs.splice(dragSpecFromIdx, 1);
        let insertAt = targetIdx;
        if (dragSpecFromIdx < targetIdx) insertAt = insertAfter ? targetIdx : targetIdx - 1;
        else insertAt = insertAfter ? targetIdx + 1 : targetIdx;
        state.formSpecs.splice(Math.max(0, Math.min(insertAt, state.formSpecs.length)), 0, moved);
        renderSpecEditorRows();
      }
      dragSpecFromIdx = null;
    });

    specBody.addEventListener('dragend', () => {
      dragSpecFromIdx = null;
      $$('#specRowsBody tr').forEach((r) => {
        r.draggable = false;
        r.classList.remove('spec-drop-above', 'spec-drop-below', 'spec-row-dragging');
      });
    });

    $('#btnToggleSidebar').onclick = () => {
      $('#sidebar').classList.toggle('open');
      $('#sidebarBackdrop').classList.toggle('open');
    };
    $('#sidebarBackdrop').onclick = () => {
      $('#sidebar').classList.remove('open');
      $('#sidebarBackdrop').classList.remove('open');
    };

    $('#btnDashNewCustomer').onclick = () => openCustomerForm();
    $('#btnNewCustomer').onclick = () => openCustomerForm();
    $('#btnQuickAddCustomer').onclick = () => openCustomerForm();
    $('#btnDashNewBrief').onclick = () => openBriefForm();
    $('#btnNewBrief').onclick = () => openBriefForm();
    $('#btnProjectNewBrief').onclick = () => openBriefForm();
    $('#btnMobileNewBrief').onclick = () => openBriefForm();
    $('#btnExportMonthlyExcel').onclick = exportMonthlySummaryExcel;

    $('#formCustomer').addEventListener('submit', handleSaveCustomer);
    $('#formBrief').addEventListener('submit', (e) => {
      e.preventDefault();
      saveBriefRecord();
    });

    const addCheck = () => {
      const txt = $('#newChecklistInput').value.trim();
      if (!txt) return;
      state.formChecklist.push({ text: txt, done: false });
      $('#newChecklistInput').value = '';
      renderFormChecklist();
    };
    $('#btnAddChecklistItem').onclick = addCheck;
    $('#newChecklistInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCheck();
      }
    });

    // Google Drive links add
    const addDriveLink = () => {
      const name = ($('#newDriveDocName').value || '').trim();
      const url = normalizeDriveUrl($('#newDriveDocUrl').value || '');
      if (!url) {
        toast('Vui lòng dán link Google Drive trước khi thêm!', 'error');
        return;
      }
      state.formDriveLinks.push({
        name: name || 'Tài liệu Google Drive',
        url,
      });
      $('#newDriveDocName').value = '';
      $('#newDriveDocUrl').value = '';
      renderFormDriveLinks();
    };
    $('#btnAddDriveLink').onclick = addDriveLink;
    $('#newDriveDocUrl').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addDriveLink();
      }
    });

    $('#btnBriefViewCards').onclick = () => setBriefViewMode('cards');
    $('#btnBriefViewTable').onclick = () => setBriefViewMode('table');
    $('#briefSearch').addEventListener('input', renderBriefsList);
    $('#briefFilterCap').addEventListener('input', renderBriefsList);
    $('#briefFilterEquip').addEventListener('change', renderBriefsList);
    $('#briefFilterRef').addEventListener('change', renderBriefsList);
    $('#briefFilterStatus').addEventListener('change', renderBriefsList);
    if ($('#btnQuickFilterTiepNhan')) {
      $('#btnQuickFilterTiepNhan').onclick = () => {
        const sel = $('#briefFilterStatus');
        if (!sel) return;
        sel.value = sel.value === 'tiep_nhan' ? '' : 'tiep_nhan';
        renderBriefsList();
      };
    }
    if ($('#btnProjectFilterTiepNhan')) {
      $('#btnProjectFilterTiepNhan').onclick = () => {
        state.projectOnlyTiepNhan = !state.projectOnlyTiepNhan;
        renderProjectsList();
      };
    }
    $('#briefFilterCustomer').addEventListener('change', renderBriefsList);
    $('#briefFilterPriority').addEventListener('change', renderBriefsList);
    $('#briefFilterDateFrom').addEventListener('change', renderBriefsList);
    $('#briefFilterDateTo').addEventListener('change', renderBriefsList);
    $('#briefFilterMonth').addEventListener('change', renderBriefsList);
    $('#briefFilterYear').addEventListener('change', renderBriefsList);
    $('#btnResetBriefFilters').onclick = () => {
      $('#briefSearch').value = '';
      $('#briefFilterCap').value = '';
      $('#briefFilterEquip').value = '';
      $('#briefFilterRef').value = '';
      $('#briefFilterStatus').value = '';
      $('#briefFilterCustomer').value = '';
      $('#briefFilterPriority').value = '';
      $('#briefFilterDateFrom').value = '';
      $('#briefFilterDateTo').value = '';
      $('#briefFilterMonth').value = '';
      $('#briefFilterYear').value = '';
      renderBriefsList();
    };
    $('#projectSearch').addEventListener('input', renderProjectsList);
    $('#customerSearch').addEventListener('input', renderCustomersList);

    $('#btnLightboxClose').onclick = closeLightbox;
    $('#btnLightboxDownload').onclick = () => {
      if (state.activeLightboxFile) {
        triggerDownload(state.activeLightboxFile.blob, state.activeLightboxFile.name);
      }
    };

    $('#btnExportBackup').onclick = () => openModal('modalBackupExport');
    $('#btnBackupJson').onclick = handleExportBackupJson;
    $('#btnBackupNotebookMd').onclick = handleExportNotebookMarkdown;
    $('#btnBackupNotebookPdf').onclick = handleExportNotebookPdf;
    $('#btnBackupFullExcel').onclick = handleExportFullBackupExcel;
    $('#btnImportBackup').onclick = () => $('#inputImportBackup').click();
    $('#inputImportBackup').addEventListener('change', (e) => {
      handleImportBackup(e.target.files[0]);
      e.target.value = '';
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const openPopovers = $$('.hum-popover.open');
        if (openPopovers.length > 0) {
          openPopovers.forEach((p) => p.classList.remove('open'));
          $$('.hum-info-btn.active').forEach((b) => b.classList.remove('active'));
          return;
        }
        if ($('#lightbox').classList.contains('open')) {
          closeLightbox();
        } else {
          $$('.modal-overlay.open').forEach((m) => {
            // Không đóng cửa sổ tạo/chỉnh sửa phiếu bằng phím Esc để tránh mất dữ liệu đang nhập
            if (m.id === 'modalBrief') return;
            closeModal(m.id);
          });
        }
      }
    });
  }

  async function init() {
    bindEvents();
    await QLKHDB.open();
    await reloadData();

    if (state.cloudConfig && state.cloudConfig.url) {
      await cloudPullData(true);
    } else {
      setCloudUiState('offline');
    }

    // One-time cleanup of all demo customers & demo briefs (both locally & on Google Sheet)
    const removedDemo = await QLKHDB.purgeDemoDataOnce();
    if (removedDemo) {
      await reloadData();
      if (state.cloudConfig && state.cloudConfig.url) {
        await cloudPushData(true);
      }
    }
  }

  init().catch((err) => {
    console.error(err);
    alert('Không thể khởi tạo cơ sở dữ liệu trình duyệt (IndexedDB): ' + err.message);
  });
})();
