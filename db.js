/**
 * H-Design QLKH — IndexedDB Local Storage Layer
 * Tailored for Industrial Refrigeration & Mechanical Customer Confirmation Sheets
 */
const DB_NAME = 'HDesign_QLKH_DB';
const DB_VERSION = 3;

const DEFAULT_CLOUD_CONFIG = {
  url: 'https://script.google.com/macros/s/AKfycbzTVpUX7_kEqn7CDE4GOswSH83Ekje3donc1c3rN3Wsctvvyx9s95k735y9wW_RztyE1Q/exec',
  token: '',
  lastSyncAt: '',
};

const DEFAULT_COMPANY_PROFILE = {
  name: 'H-DESIGN ENGINEERING SOLUTION',
  tagline: 'Giải pháp Thiết kế Hệ thống Lạnh & Cơ khí Công nghiệp',
  engineer: 'KS. Nguyễn Huy',
  phone: '0909 000 000',
  email: 'design@h-design.vn',
  address: 'TP. Hồ Chí Minh, Việt Nam',
};

const PRODUCT_TEMPLATES = {
  dan_lanh_dong_gio: {
    name: 'Dàn lạnh / FCU chạy gas',
    defaultTitle: 'Dàn lạnh',
    equipSuggestions: ['Dàn lạnh', 'FCU', 'Dàn lạnh kho trữ', 'Dàn lạnh kho', 'Dàn lạnh tiền đông', 'Dàn lạnh phòng đệm', 'Dàn coil'],
    specs: [
      { key: 'capacity', label: 'Công suất (kW)', value: '', note: '', highlight: false, capColor: 'thiet_ke', isPrimaryQtyRow: true, datalist: '' },
      { key: 'refrigerant', label: 'Môi chất', value: '', note: '', highlight: false, datalist: 'listRefrigerants' },
      { key: 'temp', label: 'Te / T room (°C)', value: '', note: '', highlight: false, placeholder: 'VD: -30 / -23', datalist: '' },
      { key: 'humidity', label: 'Độ ẩm (%)', value: '', note: '', highlight: false, placeholder: 'VD: 80% / 85% / 90% / 95%', datalist: 'listHumidity' },
      { key: 'tube', label: 'Ống', value: '', note: '', highlight: false, datalist: 'listTubes' },
      { key: 'fins', label: 'Cánh tản nhiệt', value: '', note: '', highlight: false, datalist: 'listFins' },
      { key: 'operation', label: 'PP vận hành', value: '', note: '', highlight: false, datalist: 'listOperation' },
      { key: 'defrost', label: 'Xả đá', value: '', note: '', highlight: false, datalist: 'listDefrost' },
      { key: 'fan', label: 'Quạt', value: '', note: '', highlight: false, datalist: 'listFans' },
      { key: 'air_throw', label: 'Khoảng thổi xa (m)', value: '', note: '', highlight: false, placeholder: 'VD: 15 m', datalist: '' },
      { key: 'buffer_room', label: 'Phòng đệm', value: '', note: '', highlight: false, placeholder: 'VD: Có / Không (không có → khe lá thưa)', datalist: 'listBufferRoom' },
    ],
  },
  fcu: {
    name: 'FCU (Nước lạnh / Glycol)',
    defaultTitle: 'FCU',
    equipSuggestions: ['FCU', 'FCU + RH', 'Dàn coil lạnh'],
    specs: [
      { key: 'capacity', label: 'Công suất (kW)', value: '', note: '', highlight: false, capColor: 'thiet_ke', isPrimaryQtyRow: true, datalist: '' },
      { key: 'refrigerant', label: 'Môi chất', value: '', note: '', highlight: false, datalist: 'listRefrigerants' },
      { key: 'temp_in_out', label: 'Tin / Tout (°C)', value: '', note: '', highlight: false, placeholder: 'VD: +2.5 / +7.5', datalist: '' },
      { key: 'temp', label: 'T room (°C)', value: '', note: '', highlight: false, placeholder: 'VD: +12', datalist: '' },
      { key: 'humidity', label: 'Độ ẩm (%)', value: '', note: '', highlight: false, placeholder: 'VD: 80% / 85%', datalist: 'listHumidity' },
      { key: 'tube', label: 'Ống', value: '', note: '', highlight: false, datalist: 'listTubes' },
      { key: 'fins', label: 'Cánh tản nhiệt', value: '', note: '', highlight: false, datalist: 'listFins' },
      { key: 'operation', label: 'PP vận hành', value: '', note: '', highlight: false, datalist: 'listOperation' },
      { key: 'fan', label: 'Quạt', value: '', note: '', highlight: false, datalist: 'listFans' },
      { key: 'air_throw', label: 'Khoảng thổi xa (m)', value: '', note: '', highlight: false, placeholder: 'VD: 10 m', datalist: '' },
    ],
  },
  dong_gio: {
    name: 'Đông gió (Thổi nóc / Thổi thẳng / Dạng treo)',
    defaultTitle: 'Đông gió',
    equipSuggestions: ['Đông gió', 'Đông gió thổi nóc', 'Đông gió thổi thẳng', 'Đông gió dạng treo'],
    specs: [
      { key: 'capacity', label: 'Công suất (kW)', value: '', note: '', highlight: false, capColor: 'thiet_ke', isPrimaryQtyRow: true, datalist: '' },
      { key: 'refrigerant', label: 'Môi chất', value: '', note: '', highlight: false, datalist: 'listRefrigerants' },
      { key: 'temp', label: 'Te / T room (°C)', value: '', note: '', highlight: false, placeholder: 'VD: -45 / -38', datalist: '' },
      { key: 'humidity', label: 'Độ ẩm (%)', value: '', note: '', highlight: false, placeholder: 'VD: 95%', datalist: 'listHumidity' },
      { key: 'tube', label: 'Ống', value: '', note: '', highlight: false, datalist: 'listTubes' },
      { key: 'fins', label: 'Cánh tản nhiệt', value: '', note: '', highlight: false, datalist: 'listFins' },
      { key: 'operation', label: 'PP vận hành', value: '', note: '', highlight: false, datalist: 'listOperation' },
      { key: 'defrost', label: 'Xả đá', value: '', note: '', highlight: false, datalist: 'listDefrost' },
      { key: 'fan', label: 'Quạt', value: '', note: '', highlight: false, datalist: 'listFans' },
      { key: 'room_size', label: 'Kích thước lọt lòng phòng', value: '', note: '', highlight: false, placeholder: 'VD: W4000 x H3550 mm', datalist: '' },
    ],
  },
  iqf: {
    name: 'Dàn coil IQF',
    defaultTitle: 'Dàn coil IQF',
    equipSuggestions: ['Dàn coil IQF', 'IQF'],
    specs: [
      { key: 'capacity', label: 'Công suất (kW)', value: '', note: '', highlight: false, capColor: 'thiet_ke', isPrimaryQtyRow: true, datalist: '' },
      { key: 'refrigerant', label: 'Môi chất', value: '', note: '', highlight: false, datalist: 'listRefrigerants' },
      { key: 'temp', label: 'Te / T room (°C)', value: '', note: '', highlight: false, placeholder: 'VD: -45 / -38', datalist: '' },
      { key: 'humidity', label: 'Độ ẩm (%)', value: '', note: '', highlight: false, placeholder: 'VD: 95%', datalist: 'listHumidity' },
      { key: 'tube', label: 'Ống', value: '', note: '', highlight: false, datalist: 'listTubes' },
      { key: 'fins', label: 'Cánh tản nhiệt', value: '', note: '', highlight: false, datalist: 'listFins' },
      { key: 'operation', label: 'PP vận hành', value: '', note: '', highlight: false, datalist: 'listOperation' },
      { key: 'unit_size', label: 'Kích thước phủ bì dàn', value: '', note: '', highlight: false, placeholder: 'VD: L4900 x W600 x H1000', datalist: '' },
      { key: 'air_velocity', label: 'Tốc độ gió (m/s)', value: '', note: '', highlight: false, placeholder: 'VD: 2.7', datalist: '' },
      { key: 'air_dir', label: 'Hướng gió', value: '', note: '', highlight: false, placeholder: 'VD: Từ dưới lên', datalist: '' },
      { key: 'frost_thickness', label: 'Độ bám tuyết (mm)', value: '', note: '', highlight: false, placeholder: 'VD: 0.5', datalist: '' },
    ],
  },
  dan_ngung: {
    name: 'Dàn ngưng bay hơi / Giải nhiệt gió',
    equipSuggestions: ['Dàn ngưng bay hơi', 'Dàn ngưng giải nhiệt gió', 'Dàn ngưng ống chùm'],
    specs: [
      { key: 'capacity', label: 'Công suất thải nhiệt (kW)', value: '', note: '', highlight: false, capColor: 'thiet_ke', isPrimaryQtyRow: true, datalist: '' },
      { key: 'refrigerant', label: 'Môi chất', value: '', note: '', highlight: false, datalist: 'listRefrigerants' },
      { key: 'temp', label: 'Tc / T bầu ướt (°C)', value: '', note: '', highlight: false, placeholder: 'VD: +38 / +28', datalist: '' },
      { key: 'tube', label: 'Ống trao đổi nhiệt', value: '', note: '', highlight: false, datalist: 'listTubes' },
      { key: 'fan', label: 'Quạt', value: '', note: '', highlight: false, datalist: 'listFans' },
      { key: 'pump', label: 'Bơm nước giải nhiệt', value: '', note: '', highlight: false, placeholder: 'VD: 2.2 kW - Inox', datalist: '' },
      { key: 'casing', label: 'Vỏ dàn (Casing)', value: '', note: '', highlight: false, placeholder: 'VD: Inox 304 / Tôn mạ kẽm', datalist: '' },
      { key: 'power', label: 'Nguồn điện', value: '', note: '', highlight: false, placeholder: 'VD: 3P - 380V - 50Hz', datalist: '' },
      { key: 'max_unit_size', label: 'Kích thước bao tối đa', value: '', note: '', highlight: false, placeholder: 'VD: L3500 x W2200 x H2800', datalist: '' },
    ],
  },
  cum_may: {
    name: 'Cụm máy nén dàn ngưng',
    equipSuggestions: ['Cụm máy nén trục vít', 'Cụm máy nén piston', 'Cụm Rack máy nén'],
    specs: [
      { key: 'capacity', label: 'Công suất lạnh (kW)', value: '', note: '', highlight: false, capColor: 'thiet_ke', isPrimaryQtyRow: true, datalist: '' },
      { key: 'refrigerant', label: 'Môi chất', value: '', note: '', highlight: false, datalist: 'listRefrigerants' },
      { key: 'temp', label: 'Te / Tc (°C)', value: '', note: '', highlight: false, placeholder: 'VD: -35 / +38', datalist: '' },
      { key: 'compressor', label: 'Máy nén (Hãng / Model)', value: '', note: '', highlight: false, placeholder: 'VD: Bitzer / Mycom / Hanbell', datalist: '' },
      { key: 'condenser', label: 'Kiểu giải nhiệt', value: '', note: '', highlight: false, placeholder: 'VD: Giải nhiệt gió / Nước / Bay hơi', datalist: '' },
      { key: 'receiver', label: 'Bình chứa cao áp', value: '', note: '', highlight: false, placeholder: 'VD: 200 Lít - 25 bar', datalist: '' },
      { key: 'panel', label: 'Tủ điện điều khiển', value: '', note: '', highlight: false, placeholder: 'VD: PLC + Biến tần / Cơ', datalist: '' },
      { key: 'power', label: 'Nguồn điện', value: '', note: '', highlight: false, placeholder: 'VD: 3P - 380V - 50Hz', datalist: '' },
    ],
  },
  cap_dong_iqf: {
    name: 'Tủ đông tiếp xúc / Băng chuyền IQF',
    equipSuggestions: ['Tủ đông tiếp xúc', 'Băng chuyền IQF siêu tốc', 'Băng chuyền xoắn ốc (Spiral)'],
    specs: [
      { key: 'capacity', label: 'Công suất lạnh (kW)', value: '', note: '', highlight: false, capColor: 'thiet_ke', isPrimaryQtyRow: true, datalist: '' },
      { key: 'throughput', label: 'Năng suất cấp đông (kg/h)', value: '', note: '', highlight: false, placeholder: 'VD: 500 kg/giờ', datalist: '' },
      { key: 'product_type', label: 'Sản phẩm cấp đông', value: '', note: '', highlight: false, placeholder: 'VD: Tôm sú, Cá tra fillet...', datalist: '' },
      { key: 'product_temp', label: 'Nhiệt độ SP (Vào → Ra)', value: '', note: '', highlight: false, placeholder: 'VD: +15°C → -18°C', datalist: '' },
      { key: 'refrigerant', label: 'Môi chất', value: '', note: '', highlight: false, datalist: 'listRefrigerants' },
      { key: 'temp', label: 'Nhiệt độ bay hơi Te (°C)', value: '', note: '', highlight: false, placeholder: 'VD: -40°C', datalist: '' },
      { key: 'operation', label: 'PP cấp dịch', value: '', note: '', highlight: false, datalist: 'listOperation' },
      { key: 'freeze_time', label: 'Thời gian cấp đông', value: '', note: '', highlight: false, placeholder: 'VD: 20 - 30 phút', datalist: '' },
      { key: 'max_unit_size', label: 'Kích thước bao tối đa', value: '', note: '', highlight: false, placeholder: 'VD: L8500 x W2400 x H2600', datalist: '' },
    ],
  },
};

const DEFAULT_SPEC_TEMPLATE = [
  ...PRODUCT_TEMPLATES.dan_lanh_dong_gio.specs,
  { key: 'room_size', label: 'Kích thước lọt lòng phòng', value: '', note: '', highlight: false, datalist: '' },
];

const DEFAULT_OPTIONAL_SPECS = [
  { key: 'room_size', label: 'Kích thước lọt lòng phòng', placeholder: 'VD: W4100 x H2700' },
  { key: 'buffer_room', label: 'Phòng đệm', placeholder: 'VD: Có / Không (không có → khe lá thưa)' },
  { key: 'fin_pitch', label: 'Bước cánh (Fin pitch)', placeholder: 'VD: 8 / 10 / 12 mm' },
  { key: 'air_flow', label: 'Lưu lượng gió (m³/h)', placeholder: 'VD: 45.000 m³/h' },
  { key: 'casing', label: 'Vỏ dàn (Casing)', placeholder: 'VD: Inox 304 / Nhôm / Sơn tĩnh điện' },
  { key: 'power', label: 'Nguồn điện', placeholder: 'VD: 3P - 380V - 50Hz' },
  { key: 'fan_qty', label: 'SL & Đường kính quạt', placeholder: 'VD: 3 quạt Ø630' },
  { key: 'header_side', label: 'Vị trí ống góp (Header)', placeholder: 'VD: Bên trái nhìn từ mặt quạt' },
  { key: 'drain_pan', label: 'Khay nước & Ống thoát', placeholder: 'VD: Inox 304, có sưởi khay' },
  { key: 'pressure', label: 'Áp suất thiết kế / Thử', placeholder: 'VD: 25 bar' },
  { key: 'max_unit_size', label: 'Kích thước bao dàn tối đa', placeholder: 'VD: L3800 x W1100 x H2200' },
  { key: 'product_type', label: 'Sản phẩm cấp đông', placeholder: 'VD: Tôm, Cá tra, Thịt...' },
  { key: 'product_temp', label: 'Nhiệt độ SP (Vào → Ra)', placeholder: 'VD: +15°C → -18°C' },
  { key: 'freeze_time', label: 'Thời gian cấp đông', placeholder: 'VD: 4 giờ / mẻ' },
];

const QLKHDB = (() => {
  let dbInstance = null;

  function open() {
    if (dbInstance) return Promise.resolve(dbInstance);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('customers')) {
          const store = db.createObjectStore('customers', { keyPath: 'id' });
          store.createIndex('code', 'code', { unique: false });
        }
        if (!db.objectStoreNames.contains('briefs')) {
          const store = db.createObjectStore('briefs', { keyPath: 'id' });
          store.createIndex('customerId', 'customerId', { unique: false });
          store.createIndex('status', 'status', { unique: false });
        }
        if (!db.objectStoreNames.contains('attachments')) {
          const store = db.createObjectStore('attachments', { keyPath: 'id' });
          store.createIndex('briefId', 'briefId', { unique: false });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };
      req.onsuccess = (e) => {
        dbInstance = e.target.result;
        resolve(dbInstance);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function tx(storeName, mode, operation) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = operation(store);
      if (request && typeof request.onsuccess !== 'undefined') {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      } else {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      }
    });
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  // Customers
  const getAllCustomers = () => tx('customers', 'readonly', (s) => s.getAll());
  const getCustomer = (id) => tx('customers', 'readonly', (s) => s.get(id));
  const saveCustomer = (customer) => tx('customers', 'readwrite', (s) => s.put(customer));
  const deleteCustomer = (id) => tx('customers', 'readwrite', (s) => s.delete(id));

  // Briefs
  const getAllBriefs = () => tx('briefs', 'readonly', (s) => s.getAll());
  const getBrief = (id) => tx('briefs', 'readonly', (s) => s.get(id));
  const saveBrief = (brief) => tx('briefs', 'readwrite', (s) => s.put(brief));
  const deleteBrief = async (id) => {
    const atts = await getAttachmentsByBrief(id);
    for (const att of atts) {
      await deleteAttachment(att.id);
    }
    return tx('briefs', 'readwrite', (s) => s.delete(id));
  };

  // Attachments
  const getAllAttachments = () => tx('attachments', 'readonly', (s) => s.getAll());
  const getAttachment = (id) => tx('attachments', 'readonly', (s) => s.get(id));
  const saveAttachment = (att) => tx('attachments', 'readwrite', (s) => s.put(att));
  const deleteAttachment = (id) => tx('attachments', 'readwrite', (s) => s.delete(id));
  const getAttachmentsByBrief = (briefId) =>
    tx('attachments', 'readonly', (s) => s.index('briefId').getAll(briefId));

  // Meta & Company Profile
  const getMeta = (key) => tx('meta', 'readonly', (s) => s.get(key));
  const setMeta = (key, value) => tx('meta', 'readwrite', (s) => s.put({ key, value }));

  async function getCompanyProfile() {
    const m = await getMeta('company_profile');
    return m && m.value ? { ...DEFAULT_COMPANY_PROFILE, ...m.value } : { ...DEFAULT_COMPANY_PROFILE };
  }

  async function saveCompanyProfile(profile) {
    return setMeta('company_profile', profile);
  }

  async function getOptionalSpecs() {
    const m = await getMeta('optional_specs');
    return m && Array.isArray(m.value) && m.value.length ? m.value : DEFAULT_OPTIONAL_SPECS.map((x) => ({ ...x }));
  }

  async function saveOptionalSpecs(list) {
    return setMeta('optional_specs', list);
  }

  async function getCloudConfig() {
    const m = await getMeta('cloud_config');
    if (m && m.value && m.value.url) return m.value;
    return { ...DEFAULT_CLOUD_CONFIG, ...(m && m.value ? m.value : {}), url: DEFAULT_CLOUD_CONFIG.url };
  }

  async function saveCloudConfig(cfg) {
    return setMeta('cloud_config', cfg);
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function base64ToBlob(dataUrl, fallbackType = 'application/octet-stream') {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : fallbackType;
    const binary = atob(parts[1]);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  async function exportAll() {
    const [customers, briefs, attachments, companyProfile] = await Promise.all([
      getAllCustomers(),
      getAllBriefs(),
      getAllAttachments(),
      getCompanyProfile(),
    ]);
    const serializedAttachments = [];
    for (const att of attachments) {
      const dataUrl = att.blob ? await blobToBase64(att.blob) : null;
      serializedAttachments.push({
        id: att.id,
        briefId: att.briefId,
        name: att.name,
        type: att.type,
        size: att.size,
        createdAt: att.createdAt,
        dataUrl,
      });
    }
    return {
      app: 'H-Design QLKH',
      version: 3,
      exportedAt: new Date().toISOString(),
      companyProfile,
      customers,
      briefs,
      attachments: serializedAttachments,
    };
  }

  async function importAll(payload) {
    if (!payload || !Array.isArray(payload.customers) || !Array.isArray(payload.briefs)) {
      throw new Error('File sao lưu không hợp lệ.');
    }
    const db = await open();
    await new Promise((resolve, reject) => {
      const t = db.transaction(['customers', 'briefs', 'attachments'], 'readwrite');
      t.objectStore('customers').clear();
      t.objectStore('briefs').clear();
      t.objectStore('attachments').clear();
      t.oncomplete = resolve;
      t.onerror = () => reject(t.error);
    });

    for (const c of payload.customers) await saveCustomer(c);
    for (const b of payload.briefs) await saveBrief(b);
    if (Array.isArray(payload.attachments)) {
      for (const a of payload.attachments) {
        const blob = a.dataUrl ? base64ToBlob(a.dataUrl, a.type) : new Blob([]);
        await saveAttachment({
          id: a.id,
          briefId: a.briefId,
          name: a.name,
          type: a.type,
          size: a.size,
          createdAt: a.createdAt,
          blob,
        });
      }
    }
    if (payload.companyProfile) {
      await saveCompanyProfile(payload.companyProfile);
    }
    await setMeta('seeded_v3', true);
  }

  async function seedIfEmpty() {
    const seeded = await getMeta('seeded_v3');
    if (seeded && seeded.value) return;

    const existingBriefs = await getAllBriefs();
    const onlyDemo =
      existingBriefs.length > 0 &&
      existingBriefs.every((b) => ['brief_demo_1', 'brief_demo_2', 'brief_dlsg_001'].includes(b.id));

    if (onlyDemo) {
      const db = await open();
      await new Promise((resolve, reject) => {
        const t = db.transaction(['customers', 'briefs'], 'readwrite');
        t.objectStore('customers').clear();
        t.objectStore('briefs').clear();
        t.oncomplete = resolve;
        t.onerror = () => reject(t.error);
      });
    } else if (existingBriefs.length > 0) {
      await setMeta('seeded_v3', true);
      return;
    }

    const c1 = {
      id: 'cust_dlsg',
      code: 'KH-001',
      company: 'ĐLSG',
      name: 'Phòng Kỹ thuật ĐLSG',
      phone: '0909 123 456',
      email: 'kythuat@dlsg.vn',
      industry: 'Điện lạnh công nghiệp / Kho lạnh',
      address: 'TP. Hồ Chí Minh',
      notes: 'Khách hàng đặt dàn đông gió NH3, ưu tiên ống Inox 304, cánh Nhôm, quạt Maer.',
      createdAt: '2026-11-27T08:00:00.000Z',
    };

    const b1 = {
      id: 'brief_dlsg_001',
      code: 'YC-01/1126',
      revision: 'Rev. 01',
      customerId: c1.id,
      projectName: 'Hệ thống cấp đông gió — Dự án ĐLSG',
      title: 'Đông gió - thổi thẳng',
      designType: 'thiet_ke',
      refDesignCode: '',
      quantity: '2',
      unit: 'bộ',
      preparedBy: DEFAULT_COMPANY_PROFILE.engineer,
      headerNote: '',
      status: 'cho_duyet',
      priority: 'cao',
      receivedDate: '2026-11-27',
      deadline: '2026-12-04',
      specs: [
        { key: 'capacity', label: 'Công suất (kW)', value: '50 => 55', note: '', highlight: false, capColor: 'thiet_ke', refDesignCode: '', isPrimaryQtyRow: true, datalist: '' },
        { key: 'refrigerant', label: 'Môi chất', value: 'NH3', note: '', highlight: false, datalist: 'listRefrigerants' },
        { key: 'temp', label: 'Te / T room (°C)', value: '-40 / -33', note: '', highlight: false, datalist: '' },
        { key: 'humidity', label: 'Độ ẩm (%)', value: '85%', note: '', highlight: false, placeholder: 'VD: 85%', datalist: '' },
        { key: 'tube', label: 'Ống', value: 'Inox 304', note: '', highlight: false, datalist: 'listTubes' },
        { key: 'fins', label: 'Cánh tản nhiệt', value: 'Nhôm', note: '', highlight: false, datalist: 'listFins' },
        { key: 'operation', label: 'PP vận hành', value: 'Bơm dịch', note: '', highlight: false, datalist: 'listOperation' },
        { key: 'defrost', label: 'Xả đá', value: 'Nước', note: '', highlight: false, datalist: 'listDefrost' },
        { key: 'fan', label: 'Quạt', value: 'Maer', note: '', highlight: false, datalist: 'listFans' },
        { key: 'air_throw', label: 'Khoảng thổi xa (m)', value: '25 m', note: '', highlight: false, placeholder: 'VD: 25 m', datalist: '' },
        { key: 'room_size', label: 'Kích thước lọt lòng phòng', value: 'W4100 x H2700', note: '', highlight: false, datalist: '' },
      ],
      description: 'Thiết kế dàn đông gió thổi thẳng phù hợp kích thước lọt lòng phòng W4100 x H2700 mm, chừa khoảng bảo trì và thoát nước xả đá.',
      checklist: [
        { text: 'Kiểm tra kích thước bao dàn lọt lòng phòng W4100 x H2700', done: false },
        { text: 'Tính toán diện tích trao đổi nhiệt đạt 50 => 55 kW (NH3, Te -40°C / Troom -33°C)', done: false },
        { text: 'Bố trí quạt Maer và đường ống xả đá nước', done: false },
      ],
      logs: [
        {
          time: '2026-11-27T08:30:00.000Z',
          text: 'Lập phiếu xác nhận thông số thiết kế Đông gió - thổi thẳng (2 bộ) gửi Cty ĐLSG.',
        },
      ],
      createdAt: '2026-11-27T08:30:00.000Z',
      updatedAt: '2026-11-27T08:30:00.000Z',
    };

    await saveCustomer(c1);
    await saveBrief(b1);
    await setMeta('seeded_v3', true);
  }

  async function seedExtraTestSamples() {
    const done = await getMeta('seeded_samples_5');
    if (done && done.value) return;

    const extraCustomers = [
      {
        id: 'cust_minhphu',
        code: 'KH-002',
        company: 'Thủy sản Minh Phú',
        name: 'Anh Lê Quốc Bảo',
        phone: '0918 445 889',
        email: 'bao.le@minhphu-seafood.vn',
        industry: 'Chế biến thủy sản xuất khẩu',
        address: 'KCN Khánh An, Cà Mau',
        notes: 'Môi trường hơi muối biển, ưu tiên cánh nhôm phủ Epoxy và vỏ Inox 304.',
        createdAt: '2026-11-26T09:00:00.000Z',
      },
      {
        id: 'cust_namviet',
        code: 'KH-003',
        company: 'Kho lạnh Nam Việt',
        name: 'Anh Trần Minh Tuấn',
        phone: '0908 776 543',
        email: 'tuan.tm@namvietcold.vn',
        industry: 'Kho lạnh logistics',
        address: 'KCN Long Hậu, Long An',
        notes: 'Yêu cầu xuất bản vẽ chi tiết treo trần và tải trọng điểm treo.',
        createdAt: '2026-11-27T10:30:00.000Z',
      },
      {
        id: 'cust_anphat',
        code: 'KH-004',
        company: 'Thực phẩm An Phát',
        name: 'Chị Nguyễn Thảo Vy',
        phone: '0988 221 904',
        email: 'vy.nt@anphatfoods.com',
        industry: 'Phòng sạch chế biến thực phẩm',
        address: 'KCN Tân Bình, TP. Hồ Chí Minh',
        notes: 'Yêu cầu vệ sinh rửa áp lực cao hằng ngày, độ ồn thấp.',
        createdAt: '2026-11-28T08:15:00.000Z',
      },
      {
        id: 'cust_hoanggia',
        code: 'KH-005',
        company: 'CĐL Hoàng Gia',
        name: 'Anh Phạm Đức Anh',
        phone: '0933 612 700',
        email: 'ducanh@hoanggia-me.vn',
        industry: 'Nhà thầu cơ điện lạnh',
        address: 'TP. Thủ Đức, TP. Hồ Chí Minh',
        notes: 'Thường gửi yêu cầu nhanh qua Zalo rồi bổ sung thông số chi tiết sau.',
        createdAt: '2026-11-28T11:00:00.000Z',
      },
    ];

    const extraBriefs = [
      {
        id: 'brief_demo_002',
        code: 'YC-02/1126',
        revision: 'Rev. 01',
        customerId: 'cust_minhphu',
        projectName: 'Xưởng cấp đông số 3 — Cà Mau',
        title: 'Đông gió thổi nóc',
        quantity: '4',
        unit: 'bộ',
        preparedBy: DEFAULT_COMPANY_PROFILE.engineer,
        contactInfo: 'Anh Bảo — 0918 445 889',
        headerNote: 'Lắp đặt trên sàn kỹ thuật',
        status: 'dang_thiet_ke',
        priority: 'cao',
        receivedDate: '2026-11-26',
        deadline: '2026-12-06',
        specs: [
          { key: 'capacity', label: 'Công suất (kW)', value: '75 => 80', note: 'Dùng lại mẫu thiết kế chuẩn 80kW', highlight: false, capColor: 'da_co', isPrimaryQtyRow: true, datalist: '' },
          { key: 'refrigerant', label: 'Môi chất', value: 'NH3', note: '', highlight: false, datalist: 'listRefrigerants' },
          { key: 'temp', label: 'Te / T room (°C)', value: '-42 / -35', note: '', highlight: false, datalist: '' },
          { key: 'humidity', label: 'Độ ẩm (%)', value: '85%', note: '', highlight: false, datalist: '' },
          { key: 'tube', label: 'Ống', value: 'Inox 304', note: 'Ø16 x 1.0mm', highlight: false, datalist: 'listTubes' },
          { key: 'fins', label: 'Cánh tản nhiệt', value: 'Nhôm phủ Epoxy', note: 'Chống ăn mòn muối biển (lưu ý đặc biệt)', highlight: true, datalist: 'listFins' },
          { key: 'fin_pitch', label: 'Bước cánh (Fin pitch)', value: '10 mm', note: '', highlight: false, datalist: '' },
          { key: 'operation', label: 'PP vận hành', value: 'Bơm dịch', note: 'Tỉ số tuần hoàn n=3', highlight: false, datalist: 'listOperation' },
          { key: 'defrost', label: 'Xả đá', value: 'Nước + Gas nóng', note: '', highlight: false, datalist: 'listDefrost' },
          { key: 'fan', label: 'Quạt', value: 'Ziehl-Abegg', note: '3 quạt Ø630 - 380V/3P', highlight: false, datalist: 'listFans' },
          { key: 'air_throw', label: 'Khoảng thổi xa (m)', value: '30 m', note: '', highlight: false, datalist: '' },
          { key: 'room_size', label: 'Kích thước lọt lòng phòng', value: 'W5200 x H3100', note: '', highlight: false, datalist: '' },
        ],
        description: 'Ưu tiên giao bản vẽ bố trí chân đế trước để xưởng thi công sàn đỡ.',
        checklist: [
          { text: 'Kiểm tra khoảng thoáng hút gió phía trên nóc', done: true },
          { text: 'Xác nhận lớp phủ Epoxy cánh tản nhiệt', done: false },
        ],
        logs: [
          { time: '2026-11-26T09:30:00.000Z', text: 'Khách chốt dùng lại mẫu thiết kế chuẩn 80kW, chỉ đổi cánh sang Nhôm phủ Epoxy.' },
        ],
        createdAt: '2026-11-26T09:30:00.000Z',
        updatedAt: '2026-11-28T09:00:00.000Z',
      },
      {
        id: 'brief_demo_003',
        code: 'YC-03/1126',
        revision: 'Rev. 01',
        customerId: 'cust_namviet',
        projectName: '',
        title: 'Dàn lạnh',
        quantity: '6',
        unit: 'bộ',
        preparedBy: DEFAULT_COMPANY_PROFILE.engineer,
        contactInfo: 'Anh Tuấn — 0908 776 543',
        headerNote: '',
        status: 'tiep_nhan',
        priority: 'trung_binh',
        receivedDate: '2026-11-27',
        deadline: '2026-12-10',
        specs: [
          { key: 'capacity', label: 'Công suất (kW)', value: '32 kW', note: '', highlight: false, capColor: 'thiet_ke', isPrimaryQtyRow: true, datalist: '' },
          { key: 'refrigerant', label: 'Môi chất', value: 'R404A', note: '', highlight: false, datalist: 'listRefrigerants' },
          { key: 'temp', label: 'Te / T room (°C)', value: '-28 / -20', note: '', highlight: false, datalist: '' },
          { key: 'humidity', label: 'Độ ẩm (%)', value: '90%', note: '', highlight: false, datalist: '' },
          { key: 'tube', label: 'Ống', value: 'Đồng', note: 'Ống đồng rãnh trong Ø12.7mm nhập khẩu', highlight: false, datalist: 'listTubes' },
          { key: 'fins', label: 'Cánh tản nhiệt', value: 'Nhôm', note: '', highlight: false, datalist: 'listFins' },
          { key: 'operation', label: 'PP vận hành', value: 'Tiết lưu trực tiếp (DX)', note: 'Van tiết lưu Danfoss + đầu chia dịch 12 ngõ', highlight: false, datalist: 'listOperation' },
          { key: 'defrost', label: 'Xả đá', value: 'Điện trở', note: 'Điện trở xả đá 3 pha 380V chia 2 cấp bảo vệ quá nhiệt và tự ngắt khi đạt 12°C', highlight: false, datalist: 'listDefrost' },
          { key: 'fan', label: 'Quạt', value: 'Maer', note: '4 quạt Ø500', highlight: false, datalist: 'listFans' },
          { key: 'air_throw', label: 'Khoảng thổi xa (m)', value: '22 m', note: '', highlight: false, datalist: '' },
        ],
        description: '',
        checklist: [
          { text: 'Tính tổng tải trọng treo trần panel PU 150mm', done: false },
        ],
        logs: [],
        createdAt: '2026-11-27T11:00:00.000Z',
        updatedAt: '2026-11-27T11:00:00.000Z',
      },
      {
        id: 'brief_demo_004',
        code: 'YC-04/1126',
        revision: 'Rev. 02',
        customerId: 'cust_anphat',
        projectName: 'Phòng chế biến sạch +8°C',
        title: 'FCU',
        quantity: '8',
        unit: 'cái',
        preparedBy: DEFAULT_COMPANY_PROFILE.engineer,
        contactInfo: 'Chị Vy — 0988 221 904',
        headerNote: 'Yêu cầu độ ồn thấp < 55dB',
        status: 'cho_duyet',
        priority: 'khan_cap',
        receivedDate: '2026-11-28',
        deadline: '2026-12-01',
        specs: [
          { key: 'capacity', label: 'Công suất (kW)', value: '18 kW', note: 'Thiết kế đặc biệt phòng sạch, thổi 2 mặt tốc độ gió thấp', highlight: false, capColor: 'dac_biet', isPrimaryQtyRow: true, datalist: '' },
          { key: 'refrigerant', label: 'Môi chất', value: 'Glycol', note: 'Dung dịch Glycol 30% (-5°C / 0°C)', highlight: false, datalist: 'listRefrigerants' },
          { key: 'temp', label: 'Te / T room (°C)', value: '-5 / +8', note: '', highlight: false, datalist: '' },
          { key: 'humidity', label: 'Độ ẩm (%)', value: '65%', note: '', highlight: false, datalist: '' },
          { key: 'tube', label: 'Ống', value: 'Inox 304', note: '', highlight: false, datalist: 'listTubes' },
          { key: 'fins', label: 'Cánh tản nhiệt', value: 'Inox 304', note: 'Chịu hóa chất rửa sát khuẩn hằng ngày', highlight: false, datalist: 'listFins' },
          { key: 'operation', label: 'PP vận hành', value: 'Bơm dịch', note: 'Tích hợp van điều khiển tuyến tính 3 ngả', highlight: false, datalist: 'listOperation' },
          { key: 'defrost', label: 'Xả đá', value: 'Gió tự nhiên', note: '', highlight: false, datalist: 'listDefrost' },
          { key: 'fan', label: 'Quạt', value: 'ebm-papst', note: 'Quạt EC chống nước IP66, chỉnh tốc độ 0-10V', highlight: true, datalist: 'listFans' },
          { key: 'air_throw', label: 'Khoảng thổi xa (m)', value: '8 m (mỗi bên)', note: '', highlight: false, datalist: '' },
          { key: 'casing', label: 'Vỏ dàn (Casing)', value: 'Inox 304 mờ (Hairline)', note: 'Khay nước bản lề mở nhanh để vệ sinh', highlight: false, datalist: '' },
        ],
        description: 'Toàn bộ góc cạnh bo tròn, không dùng vít lộ thiên phía dưới khay nước ngưng.',
        checklist: [
          { text: 'Kiểm tra độ ồn quạt ebm-papst ở tốc độ 70%', done: true },
          { text: 'Thiết kế khay nước mở bản lề 2 bên', done: true },
        ],
        logs: [
          { time: '2026-11-28T10:15:00.000Z', text: 'Khách yêu cầu nâng cấp quạt sang dòng EC chống nước IP66 (Rev. 02).' },
        ],
        createdAt: '2026-11-28T08:30:00.000Z',
        updatedAt: '2026-11-28T10:15:00.000Z',
      },
      {
        id: 'brief_demo_005',
        code: 'YC-05/1126',
        revision: 'Rev. 01',
        customerId: 'cust_hoanggia',
        projectName: 'Kho cấp đông nhanh 20 tấn',
        title: 'Đông gió dạng treo',
        quantity: '3',
        unit: 'bộ',
        preparedBy: DEFAULT_COMPANY_PROFILE.engineer,
        contactInfo: '',
        headerNote: '',
        status: 'tiep_nhan',
        priority: 'trung_binh',
        receivedDate: '2026-11-28',
        deadline: '2026-12-08',
        specs: [
          { key: 'capacity', label: 'Công suất (kW)', value: '45 kW', note: '', highlight: false, capColor: 'thiet_ke', isPrimaryQtyRow: true, datalist: '' },
          { key: 'refrigerant', label: 'Môi chất', value: 'R507A', note: '', highlight: false, datalist: 'listRefrigerants' },
          { key: 'temp', label: 'Te / T room (°C)', value: '-38 / -30', note: '', highlight: false, datalist: '' },
          { key: 'humidity', label: 'Độ ẩm (%)', value: '', note: 'Đang chờ khách xác nhận', highlight: false, datalist: '' },
          { key: 'tube', label: 'Ống', value: 'Đồng', note: '', highlight: false, datalist: 'listTubes' },
          { key: 'fins', label: 'Cánh tản nhiệt', value: 'Nhôm', note: '', highlight: false, datalist: 'listFins' },
          { key: 'operation', label: 'PP vận hành', value: 'Tiết lưu trực tiếp (DX)', note: '', highlight: false, datalist: 'listOperation' },
          { key: 'defrost', label: 'Xả đá', value: 'Điện trở', note: '', highlight: false, datalist: 'listDefrost' },
          { key: 'fan', label: 'Quạt', value: 'Maer', note: '', highlight: false, datalist: 'listFans' },
          { key: 'air_throw', label: 'Khoảng thổi xa (m)', value: '', note: 'Cần đo chiều dài kho', highlight: false, datalist: '' },
        ],
        description: 'Phiếu đang thu thập dở thông tin (thiếu Độ ẩm và Khoảng thổi xa nên 2 dòng này sẽ tô đỏ mờ).',
        checklist: [
          { text: 'Hỏi lại anh Đức Anh độ ẩm phòng và chiều dài kho để chốt khoảng thổi xa', done: false },
        ],
        logs: [],
        createdAt: '2026-11-28T11:10:00.000Z',
        updatedAt: '2026-11-28T11:10:00.000Z',
      },
    ];

    for (const c of extraCustomers) {
      const exists = await getCustomer(c.id);
      if (!exists) await saveCustomer(c);
    }
    for (const b of extraBriefs) {
      const exists = await getBrief(b.id);
      if (!exists) await saveBrief(b);
    }
    await setMeta('seeded_samples_5', true);
  }

  const DEMO_CUSTOMER_IDS = new Set([
    'cust_demo_1', 'cust_demo_2', 'cust_dlsg', 'cust_minhphu', 'cust_namviet', 'cust_anphat', 'cust_hoanggia'
  ]);
  const DEMO_BRIEF_IDS = new Set([
    'brief_demo_1', 'brief_demo_2', 'brief_dlsg_001', 'brief_demo_002', 'brief_demo_003', 'brief_demo_004', 'brief_demo_005'
  ]);

  async function purgeDemoDataOnce() {
    const purged = await getMeta('purged_demo_v1');
    if (purged && purged.value) return false;

    const [customers, briefs] = await Promise.all([getAllCustomers(), getAllBriefs()]);
    let removedAny = false;
    for (const b of briefs) {
      if (DEMO_BRIEF_IDS.has(b.id)) {
        await deleteBrief(b.id);
        removedAny = true;
      }
    }
    for (const c of customers) {
      if (DEMO_CUSTOMER_IDS.has(c.id)) {
        await deleteCustomer(c.id);
        removedAny = true;
      }
    }
    await setMeta('purged_demo_v1', true);
    return removedAny;
  }

  return {
    DEFAULT_COMPANY_PROFILE,
    PRODUCT_TEMPLATES,
    DEFAULT_SPEC_TEMPLATE,
    DEFAULT_OPTIONAL_SPECS,
    open,
    uid,
    getAllCustomers,
    getCustomer,
    saveCustomer,
    deleteCustomer,
    getAllBriefs,
    getBrief,
    saveBrief,
    deleteBrief,
    getAllAttachments,
    getAttachment,
    saveAttachment,
    deleteAttachment,
    getAttachmentsByBrief,
    getCompanyProfile,
    saveCompanyProfile,
    getOptionalSpecs,
    saveOptionalSpecs,
    getCloudConfig,
    saveCloudConfig,
    exportAll,
    importAll,
    purgeDemoDataOnce,
  };
})();
