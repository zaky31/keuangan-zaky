// GANTI DENGAN URL WEB APP APPS SCRIPT ANDA
const API_URL = 'https://script.google.com/macros/s/AKfycbyHBjqhcncQrbnX0lsLYCkJz3BrOftPiY2Px9WX-2XlqxZ0h5G8awFqxw19d9cSPgrM/exec';

const DEFAULT_ALOKASI = [
  'Konsumsi sehari-hari',
  'Transportasi',
  'Tagihan Tetap',
  'Lifestyle',
  'Kebutuhan Tak Terduga',
  'Zakat',
  'Tabungan'
];

let state = {
  pin: localStorage.getItem('zk_pin') || '',
  transaksi: [],
  budget: [],
  chartInstance: null
};

const rp = (num) => 'Rp' + (Number(num) || 0).toLocaleString('id-ID');

// --- HELPER BOX DIALOG INFORMASI CRUD ---
function showStatusDialog(type, title, message) {
  const dialog = document.getElementById('statusDialog');
  const spinner = document.getElementById('statusSpinner');
  const icon = document.getElementById('statusIcon');
  const btnOk = document.getElementById('btnStatusOk');

  document.getElementById('statusDialogTitle').textContent = title;
  document.getElementById('statusDialogMsg').textContent = message;

  spinner.classList.add('hidden');
  icon.classList.add('hidden');
  btnOk.classList.add('hidden');

  if (type === 'loading') {
    spinner.classList.remove('hidden');
  } else if (type === 'success') {
    icon.textContent = '✓';
    icon.className = 'status-icon success';
    btnOk.classList.remove('hidden');
  } else if (type === 'error') {
    icon.textContent = '✕';
    icon.className = 'status-icon error';
    btnOk.classList.remove('hidden');
  }

  dialog.classList.remove('hidden');
}

window.closeStatusDialog = () => {
  document.getElementById('statusDialog').classList.add('hidden');
};

// --- INISIALISASI ---
document.addEventListener('DOMContentLoaded', () => {
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  document.getElementById('filterPeriode').value = currentMonth;
  document.getElementById('trxTanggal').value = now.toISOString().split('T')[0];

  setupEvents();

  if (state.pin) {
    loadFromCache();
    unlockApp();
    fetchData();
  }
});

function setupEvents() {
  // PIN Form
  document.getElementById('pinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btnPinSubmit');
    btn.disabled = true;
    btn.textContent = 'Memeriksa PIN...';
    state.pin = document.getElementById('pinInput').value.trim();

    const ok = await fetchData();
    btn.disabled = false;
    btn.textContent = 'Buka Dashboard';

    if (ok) {
      localStorage.setItem('zk_pin', state.pin);
      document.getElementById('pinError').classList.add('hidden');
      unlockApp();
    } else {
      document.getElementById('pinError').classList.remove('hidden');
    }
  });

  // Navigasi Sidebar & Bottom Nav
  document.querySelectorAll('[data-view]').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Filter & Search
  document.getElementById('filterPeriode').addEventListener('change', renderAll);
  document.getElementById('searchTrx').addEventListener('input', renderTransaksi);
  document.getElementById('filterArus').addEventListener('change', renderTransaksi);
  document.getElementById('filterAlokasi').addEventListener('change', renderTransaksi);

  // Sync & Logout
  document.getElementById('btnSyncDesktop').addEventListener('click', () => fetchData(true));
  document.getElementById('btnSyncMobile').addEventListener('click', () => fetchData(true));
  document.getElementById('btnLogout').addEventListener('click', () => {
    localStorage.removeItem('zk_pin');
    location.reload();
  });

  // Modal Triggers
  document.getElementById('btnOpenTrxModal').addEventListener('click', () => openTrxModal());
  document.getElementById('btnFabMobile').addEventListener('click', () => openTrxModal());
  document.getElementById('btnOpenBudgetModal').addEventListener('click', () => openBudgetModal());

  // Sembunyikan dropdown alokasi jika jenis arus = kredit
  document.getElementById('trxArus').addEventListener('change', toggleAlokasiField);

  // Submit Forms
  document.getElementById('trxForm').addEventListener('submit', handleSaveTransaksi);
  document.getElementById('budgetForm').addEventListener('submit', handleSaveBudget);
}

function unlockApp() {
  document.getElementById('pinOverlay').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
}

function loadFromCache() {
  const cached = localStorage.getItem('zk_cache');
  if (cached) {
    const parsed = JSON.parse(cached);
    state.transaksi = parsed.transaksi || [];
    state.budget = parsed.budget || [];
    renderAll();
  }
}

async function fetchData(showManualDialog = false) {
  setSyncStatus('Menyinkronkan...', '#d97706');
  if (showManualDialog) {
    showStatusDialog('loading', 'Menyinkronkan Data...', 'Mengambil data terbaru dari Google Spreadsheet...');
  }
  try {
    const res = await fetch(`${API_URL}?pin=${encodeURIComponent(state.pin)}`);
    const json = await res.json();
    if (json.status !== 'success') {
      setSyncStatus('Gagal autentikasi', '#dc2626');
      if (showManualDialog) showStatusDialog('error', 'Gagal Sinkronisasi', json.message || 'PIN tidak valid.');
      return false;
    }
    state.transaksi = json.data.transaksi || [];
    state.budget = json.data.budget || [];
    localStorage.setItem('zk_cache', JSON.stringify(json.data));
    renderAll();
    setSyncStatus('Tersinkron', '#059669');
    if (showManualDialog) {
      showStatusDialog('success', 'Data Tersinkron', 'Seluruh data Transaksi dan Budget berhasil diperbarui.');
    }
    return true;
  } catch (err) {
    setSyncStatus('Offline (Mode Cache)', '#d97706');
    if (showManualDialog) showStatusDialog('error', 'Koneksi Terputus', 'Gagal terhubung ke server Apps Script.');
    return false;
  }
}

async function postAction(payload, loadingTitle, loadingMsg) {
  setSyncStatus('Memproses...', '#d97706');
  showStatusDialog('loading', loadingTitle, loadingMsg);

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, pin: state.pin })
    });
    const json = await res.json();
    if (json.status !== 'success') {
      throw new Error(json.message || 'Terjadi kesalahan saat memproses data.');
    }

    await fetchData(false);
    showStatusDialog('success', 'Berhasil!', json.message || 'Perubahan berhasil disimpan ke Spreadsheet.');
    return true;
  } catch (err) {
    setSyncStatus('Gagal memproses', '#dc2626');
    showStatusDialog('error', 'Gagal Memproses', err.message);
    return false;
  }
}

function setSyncStatus(text, color) {
  const el = document.getElementById('syncStatus');
  el.textContent = text;
  el.style.color = color;
}

function switchView(viewName) {
  document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
  document.getElementById(`view-${viewName}`).classList.add('active');

  document.querySelectorAll('[data-view]').forEach(b => {
    b.classList.toggle('active', b.dataset.view === viewName);
  });

  const titles = {
    dashboard: 'Dashboard Keuangan',
    transaksi: 'Buku Kas & Riwayat CRUD',
    budget: 'Atur Alokasi Amplop'
  };
  document.getElementById('pageTitle').textContent = titles[viewName];
}

function renderAll() {
  populateAlokasiDropdowns();
  renderDashboard();
  renderTransaksi();
  renderBudget();
}

function getActiveAlokasiList() {
  const periode = document.getElementById('filterPeriode').value;
  const fromBudget = state.budget.filter(b => b.periode === periode).map(b => b.alokasi);
  const fromTrx = state.transaksi.map(t => t.alokasi).filter(a => a && a !== '-');
  return [...new Set([...DEFAULT_ALOKASI, ...fromBudget, ...fromTrx])];
}

function populateAlokasiDropdowns() {
  const list = getActiveAlokasiList();
  const trxSelect = document.getElementById('trxAlokasi');
  const filterSelect = document.getElementById('filterAlokasi');

  trxSelect.innerHTML = list.map(a => `<option value="${a}">${a}</option>`).join('');
  filterSelect.innerHTML = '<option value="ALL">Semua Pos Alokasi</option>' +
    list.map(a => `<option value="${a}">${a}</option>`).join('');
}

function renderDashboard() {
  const periode = document.getElementById('filterPeriode').value;
  const trxBulan = state.transaksi.filter(t => String(t.tanggal_transaksi).startsWith(periode));
  const bdgBulan = state.budget.filter(b => b.periode === periode);

  const totalKredit = trxBulan.filter(t => t.jenis_arus === 'kredit').reduce((s, t) => s + t.total, 0);
  const totalDebit = trxBulan.filter(t => t.jenis_arus === 'debit').reduce((s, t) => s + t.total, 0);

  const totalBudgetAll = bdgBulan.reduce((s, b) => s + b.total_anggaran, 0);
  const budgetBelanja = bdgBulan.filter(b => b.jenis_pos.toLowerCase() !== 'tabungan').reduce((s, b) => s + b.total_anggaran, 0);
  const targetTabungan = bdgBulan.filter(b => b.jenis_pos.toLowerCase() === 'tabungan').reduce((s, b) => s + b.total_anggaran, 0);

  const unallocated = totalKredit - totalBudgetAll;
  const sisaBelanja = budgetBelanja - totalDebit;

  document.getElementById('kpiKredit').textContent = rp(totalKredit);
  document.getElementById('kpiDebit').textContent = rp(totalDebit);

  const unallocEl = document.getElementById('kpiUnallocated');
  unallocEl.textContent = rp(unallocated);
  unallocEl.className = 'kpi-value ' + (unallocated < 0 ? 'text-red' : 'text-green');
  document.getElementById('kpiUnallocatedHint').textContent =
    unallocated < 0 ? 'Peringatan: Alokasi melebihi Kredit!' : 'Kredit siap dialokasikan';

  const sisaEl = document.getElementById('kpiSisaBudget');
  sisaEl.textContent = rp(sisaBelanja);
  sisaEl.className = 'kpi-value ' + (sisaBelanja < 0 ? 'text-red' : '');
  document.getElementById('kpiTabunganHint').textContent = `Target Tabungan: ${rp(targetTabungan)}`;

  // Saldo Metode Pembayaran (Kumulatif semua waktu)
  const metodeList = ['Tunai', 'Transfer', 'Qris', 'Gopay'];
  const walletHtml = metodeList.map(m => {
    const masuk = state.transaksi
      .filter(t => t.metode_pembayaran.toLowerCase() === m.toLowerCase() && t.jenis_arus === 'kredit')
      .reduce((s, t) => s + t.total, 0);
    const keluar = state.transaksi
      .filter(t => t.metode_pembayaran.toLowerCase() === m.toLowerCase() && t.jenis_arus === 'debit')
      .reduce((s, t) => s + t.total, 0);
    return `
      <div class="wallet-item">
        <span>${m}</span>
        <strong>${rp(masuk - keluar)}</strong>
      </div>
    `;
  }).join('');
  document.getElementById('walletGrid').innerHTML = walletHtml;

  // Progress Bar per Pos Alokasi
  const progContainer = document.getElementById('budgetProgressList');
  if (bdgBulan.length === 0) {
    progContainer.innerHTML = `<p class="muted-text">Belum ada alokasi budget di periode ${periode}.</p>`;
  } else {
    progContainer.innerHTML = bdgBulan.map(b => {
      const terpakai = trxBulan
        .filter(t => t.jenis_arus === 'debit' && t.alokasi.toLowerCase() === b.alokasi.toLowerCase())
        .reduce((s, t) => s + t.total, 0);
      const pct = b.total_anggaran > 0 ? Math.min(100, Math.round((terpakai / b.total_anggaran) * 100)) : 0;
      const color = pct > 90 ? '#dc2626' : pct > 75 ? '#d97706' : '#059669';
      return `
        <div>
          <div class="prog-head">
            <span><strong>${b.alokasi}</strong> (${b.jenis_pos})</span>
            <span>${rp(terpakai)} / ${rp(b.total_anggaran)} (${pct}%)</span>
          </div>
          <div class="prog-track">
            <div class="prog-fill" style="width:${pct}%; background:${color};"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  renderChart(trxBulan);
}

function renderChart(trxBulan) {
  const debitList = trxBulan.filter(t => t.jenis_arus === 'debit');
  const grouped = {};
  debitList.forEach(t => {
    grouped[t.alokasi] = (grouped[t.alokasi] || 0) + t.total;
  });

  const labels = Object.keys(grouped);
  const values = Object.values(grouped);

  const ctx = document.getElementById('expenseChart').getContext('2d');
  if (state.chartInstance) state.chartInstance.destroy();

  state.chartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labels.length ? labels : ['Belum ada data'],
      datasets: [{
        data: values.length ? values : [1],
        backgroundColor: ['#003049', '#059669', '#d97706', '#2563eb', '#dc2626', '#7c3aed', '#64748b']
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } }
    }
  });
}

function renderTransaksi() {
  const periode = document.getElementById('filterPeriode').value;
  const q = document.getElementById('searchTrx').value.toLowerCase();
  const fArus = document.getElementById('filterArus').value;
  const fAlok = document.getElementById('filterAlokasi').value;

  const filtered = state.transaksi
    .filter(t => String(t.tanggal_transaksi).startsWith(periode))
    .filter(t => fArus === 'ALL' || t.jenis_arus === fArus)
    .filter(t => fAlok === 'ALL' || t.alokasi.toLowerCase() === fAlok.toLowerCase())
    .filter(t =>
      String(t.kebutuhan).toLowerCase().includes(q) ||
      String(t.id_transaksi).toLowerCase().includes(q)
    )
    .sort((a, b) => b.tanggal_transaksi.localeCompare(a.tanggal_transaksi) || b.id_transaksi.localeCompare(a.id_transaksi));

  // Render Tabel Desktop/Tablet
  const tbody = document.getElementById('trxTableBody');
  tbody.innerHTML = filtered.map(t => {
    const badgeClass = t.jenis_arus === 'kredit' ? 'badge-kredit' : t.jenis_arus === 'mutasi' ? 'badge-mutasi' : 'badge-debit';
    return `
      <tr>
        <td><span class="id-tag">${t.id_transaksi}</span></td>
        <td>${t.tanggal_transaksi}</td>
        <td><strong>${t.kebutuhan}</strong></td>
        <td>${t.alokasi}</td>
        <td>${t.metode_pembayaran}</td>
        <td><span class="badge ${badgeClass}">${t.jenis_arus}</span></td>
        <td class="text-right"><strong>${rp(t.total)}</strong></td>
        <td class="text-center">
          <button class="action-btn" onclick="editTransaksi('${t.id_transaksi}')">Edit</button>
          <button class="action-btn del" onclick="deleteTransaksi('${t.id_transaksi}')">Hapus</button>
        </td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="8" class="text-center muted-text">Tidak ada transaksi ditemukan.</td></tr>';

  // Render Card List Mobile
  const mobileList = document.getElementById('trxMobileList');
  mobileList.innerHTML = filtered.map(t => {
    const colorClass = t.jenis_arus === 'kredit' ? 'text-green' : 'text-red';
    const prefix = t.jenis_arus === 'kredit' ? '+' : '-';
    return `
      <div class="trx-mobile-card">
        <div>
          <span class="id-tag">${t.id_transaksi}</span> <strong>${t.kebutuhan}</strong>
          <div class="trx-mobile-meta">${t.tanggal_transaksi} • ${t.alokasi} • ${t.metode_pembayaran}</div>
        </div>
        <div class="text-right">
          <strong class="${colorClass}">${prefix}${rp(t.total)}</strong>
          <div style="margin-top:6px;">
            <button class="action-btn" onclick="editTransaksi('${t.id_transaksi}')">Edit</button>
            <button class="action-btn del" onclick="deleteTransaksi('${t.id_transaksi}')">Hapus</button>
          </div>
        </div>
      </div>
    `;
  }).join('') || '<p class="muted-text">Tidak ada transaksi ditemukan.</p>';
}

function renderBudget() {
  const periode = document.getElementById('filterPeriode').value;
  document.getElementById('budgetPeriodeLabel').textContent = periode;

  const bdgBulan = state.budget.filter(b => b.periode === periode);
  const trxBulan = state.transaksi.filter(t => String(t.tanggal_transaksi).startsWith(periode) && t.jenis_arus === 'debit');

  const tbody = document.getElementById('budgetTableBody');
  tbody.innerHTML = bdgBulan.map(b => {
    const terpakai = trxBulan
      .filter(t => t.alokasi.toLowerCase() === b.alokasi.toLowerCase())
      .reduce((s, t) => s + t.total, 0);
    const sisa = b.total_anggaran - terpakai;
    return `
      <tr>
        <td><span class="id-tag">${b.id_budget}</span></td>
        <td><strong>${b.alokasi}</strong></td>
        <td>${b.jenis_pos}</td>
        <td class="text-right">${rp(b.total_anggaran)}</td>
        <td class="text-right">${rp(terpakai)}</td>
        <td class="text-right ${sisa < 0 ? 'text-red' : 'text-green'}"><strong>${rp(sisa)}</strong></td>
        <td class="text-center">
          <button class="action-btn" onclick="editBudget('${b.id_budget}')">Edit</button>
          <button class="action-btn del" onclick="deleteBudget('${b.id_budget}')">Hapus</button>
        </td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="7" class="text-center muted-text">Belum ada pos anggaran bulan ini.</td></tr>';
}

// --- CRUD HANDLERS TRANSAKSI ---
function toggleAlokasiField() {
  const arus = document.getElementById('trxArus').value;
  document.getElementById('groupAlokasi').style.display = arus === 'kredit' ? 'none' : 'flex';
}

function openTrxModal(item = null) {
  document.getElementById('trxModalTitle').textContent = item ? `Edit Transaksi (${item.id_transaksi})` : 'Catat Transaksi Baru';
  document.getElementById('trxId').value = item ? item.id_transaksi : '';
  document.getElementById('trxArus').value = item ? item.jenis_arus : 'debit';
  document.getElementById('trxTanggal').value = item ? item.tanggal_transaksi : new Date().toISOString().split('T')[0];
  document.getElementById('trxKebutuhan').value = item ? item.kebutuhan : '';
  if (item && item.alokasi !== '-') document.getElementById('trxAlokasi').value = item.alokasi;
  document.getElementById('trxMetode').value = item ? item.metode_pembayaran : 'Tunai';
  document.getElementById('trxTotal').value = item ? item.total : '';
  toggleAlokasiField();
  document.getElementById('trxModal').classList.remove('hidden');
}

window.editTransaksi = (id) => {
  const item = state.transaksi.find(t => t.id_transaksi === id);
  if (item) openTrxModal(item);
};

window.deleteTransaksi = async (id) => {
  if (!confirm(`Hapus transaksi ${id} secara permanen dari Spreadsheet?`)) return;
  await postAction(
    { action: 'deleteTransaksi', id },
    'Menghapus Transaksi...',
    `Sedang menghapus data ${id} dari Spreadsheet...`
  );
};

async function handleSaveTransaksi(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSaveTrx');
  btn.disabled = true;

  const id = document.getElementById('trxId').value;
  const data = {
    id_transaksi: id,
    jenis_arus: document.getElementById('trxArus').value,
    tanggal_transaksi: document.getElementById('trxTanggal').value,
    kebutuhan: document.getElementById('trxKebutuhan').value.trim(),
    alokasi: document.getElementById('trxAlokasi').value,
    metode_pembayaran: document.getElementById('trxMetode').value,
    total: Number(document.getElementById('trxTotal').value)
  };

  closeModal('trxModal');
  await postAction(
    { action: id ? 'updateTransaksi' : 'createTransaksi', data },
    id ? 'Memperbarui Transaksi...' : 'Menyimpan Transaksi...',
    id ? `Sedang memperbarui ${id} ke Spreadsheet...` : 'Sedang menyimpan transaksi baru ke Spreadsheet...'
  );
  btn.disabled = false;
}

// --- CRUD HANDLERS BUDGET ---
function openBudgetModal(item = null) {
  const periode = document.getElementById('filterPeriode').value;
  document.getElementById('budgetModalTitle').textContent = item ? `Edit Pos Budget (${item.id_budget})` : 'Tambah Pos Budget';
  document.getElementById('budgetId').value = item ? item.id_budget : '';
  document.getElementById('budgetPeriode').value = item ? item.periode : periode;
  document.getElementById('budgetJenis').value = item ? item.jenis_pos : 'Belanja';
  document.getElementById('budgetAlokasi').value = item ? item.alokasi : '';
  document.getElementById('budgetTotal').value = item ? item.total_anggaran : '';
  document.getElementById('budgetModal').classList.remove('hidden');
}

window.editBudget = (id) => {
  const item = state.budget.find(b => b.id_budget === id);
  if (item) openBudgetModal(item);
};

window.deleteBudget = async (id) => {
  if (!confirm(`Hapus pos anggaran ${id}?`)) return;
  await postAction(
    { action: 'deleteBudget', id },
    'Menghapus Pos Budget...',
    `Sedang menghapus ${id} dari Spreadsheet...`
  );
};

async function handleSaveBudget(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSaveBudget');
  btn.disabled = true;

  const id = document.getElementById('budgetId').value;
  const data = {
    id_budget: id,
    periode: document.getElementById('budgetPeriode').value,
    jenis_pos: document.getElementById('budgetJenis').value,
    alokasi: document.getElementById('budgetAlokasi').value.trim(),
    total_anggaran: Number(document.getElementById('budgetTotal').value)
  };

  closeModal('budgetModal');
  await postAction(
    { action: id ? 'updateBudget' : 'createBudget', data },
    id ? 'Memperbarui Budget...' : 'Menyimpan Budget...',
    id ? `Sedang memperbarui pos ${data.alokasi}...` : `Sedang menambahkan pos ${data.alokasi} ke Spreadsheet...`
  );
  btn.disabled = false;
}

window.closeModal = (id) => {
  document.getElementById(id).classList.add('hidden');
};
