import { useState, useMemo, useEffect } from 'react'
import * as XLSX from 'xlsx'

const STORAGE_KEY = 'tamanh_orders'
const useSheets = import.meta.env.VITE_USE_SHEETS === 'true'

const STATUS_OPTIONS = ['Mới', 'Đang xử lý', 'Đã giao', 'Hoàn thành', 'Huỷ']
const STATUS_CLASS = { 'Mới': 'badge-new', 'Đang xử lý': 'badge-pending', 'Đã giao': 'badge-pending', 'Hoàn thành': 'badge-done', 'Huỷ': 'badge-cancel' }

const EMPTY_ORDER = {
  ngayThang: '', tenKH: '', soDienThoai: '', sanPham: '',
  thanhTien: '', tienCoc: '', conLai: '', ngayDat: '',
  ngayGuiHang: '', giaoThoMay: '', thoMayTra: '', giaoThoTheu: '', thoTheuTra: '', trangThai: 'Mới'
}

function fmtDate(d) {
  if (!d) return ''
  if (d instanceof Date) return d.toLocaleDateString('vi-VN')
  return d
}

function fmtMoney(v) {
  if (!v && v !== 0) return ''
  const n = typeof v === 'string' ? parseFloat(v.replace(/,/g,'')) : v
  if (isNaN(n)) return v
  return n.toLocaleString('vi-VN') + '₫'
}

function parseExcelDate(v) {
  if (!v) return ''
  if (v instanceof Date) return v.toISOString().split('T')[0]
  if (typeof v === 'number') {
    const d = new Date((v - 25569) * 86400 * 1000)
    return d.toISOString().split('T')[0]
  }
  return String(v)
}

function sheetsApiHeaders() {
  const h = { Accept: 'application/json' }
  const t = import.meta.env.VITE_SHEETS_SYNC_TOKEN
  if (t) h.Authorization = `Bearer ${t}`
  return h
}

export default function App() {
  const [tab, setTab] = useState('orders')
  const [orders, setOrders] = useState(() => {
    if (useSheets) return []
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') } catch { return [] }
  })
  const [sheetLoading, setSheetLoading] = useState(useSheets)
  const [sheetError, setSheetError] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('Tất cả')
  const [page, setPage] = useState(1)
  const [showModal, setShowModal] = useState(false)
  const [editOrder, setEditOrder] = useState(null)
  const [form, setForm] = useState(EMPTY_ORDER)
  const [showImport, setShowImport] = useState(false)
  const [importMsg, setImportMsg] = useState('')

  const PER_PAGE = 15

  useEffect(() => {
    if (!useSheets) return
    let cancelled = false
    ;(async () => {
      setSheetError('')
      setSheetLoading(true)
      try {
        const res = await fetch('/api/orders', { headers: sheetsApiHeaders() })
        const j = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(j.error || res.statusText)
        if (!cancelled) setOrders(Array.isArray(j.orders) ? j.orders : [])
      } catch (e) {
        if (!cancelled) setSheetError(e.message || String(e))
      } finally {
        if (!cancelled) setSheetLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [])

  async function save(data) {
    if (!useSheets) {
      setOrders(data)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
      return
    }
    setSyncing(true)
    setSheetError('')
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { ...sheetsApiHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ orders: data }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || res.statusText)
      setOrders(data)
    } catch (e) {
      const msg = e.message || String(e)
      setSheetError(msg)
      throw e
    } finally {
      setSyncing(false)
    }
  }

  function openAdd() {
    setForm({ ...EMPTY_ORDER, ngayDat: new Date().toISOString().split('T')[0] })
    setEditOrder(null)
    setShowModal(true)
  }

  function openEdit(o) {
    setForm({ ...o })
    setEditOrder(o.id)
    setShowModal(true)
  }

  async function submitForm() {
    if (!form.tenKH.trim()) { alert('Vui lòng nhập tên khách hàng'); return }
    const next = editOrder !== null
      ? orders.map(o => o.id === editOrder ? { ...form, id: editOrder } : o)
      : [{ ...form, id: Date.now() }, ...orders]
    try {
      await save(next)
      setShowModal(false)
    } catch {
      alert('Không lưu được lên Google Sheet. Kiểm tra thông báo lỗi trên trang.')
    }
  }

  async function deleteOrder(id) {
    if (!confirm('Xoá đơn hàng này?')) return
    try {
      await save(orders.filter(o => o.id !== id))
    } catch {
      alert('Không cập nhật được Sheet.')
    }
  }

  function handleImport(e) {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async evt => {
      try {
        const wb = XLSX.read(evt.target.result, { type: 'array' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const rows = XLSX.utils.sheet_to_json(ws, { defval: '' })
        const imported = rows.map((r, i) => ({
          id: Date.now() + i,
          ngayThang: parseExcelDate(r['Ngày tháng'] || r['ngayThang'] || ''),
          tenKH: r['Tên KH'] || r['tenKH'] || '',
          soDienThoai: String(r['Số điện thoại '] || r['Số điện thoại'] || r['soDienThoai'] || ''),
          sanPham: r['Sản phẩm'] || r['sanPham'] || '',
          thanhTien: r['Thành tiền'] || r['thanhTien'] || '',
          tienCoc: r['Tiền cọc'] || r['tienCoc'] || '',
          conLai: r['Còn lại'] || r['conLai'] || '',
          ngayDat: parseExcelDate(r['Ngày đặt'] || r['ngayDat'] || ''),
          ngayGuiHang: parseExcelDate(r['Ngày gửi hàng'] || r['ngayGuiHang'] || ''),
          giaoThoMay: r['Giao thợ may'] || r['giaoThoMay'] || '',
          thoMayTra: r['Thợ may trả'] || r['thoMayTra'] || '',
          giaoThoTheu: r['Giao thợ thêu'] || r['giaoThoTheu'] || '',
          thoTheuTra: r['Thợ thêu trả'] || r['thoTheuTra'] || '',
          trangThai: r['Trang thái'] || r['Trạng thái'] || r['trangThai'] || 'Mới',
        })).filter(r => r.tenKH)
        await save([...imported, ...orders])
        setImportMsg(`✓ Đã nhập ${imported.length} đơn hàng`)
        setTimeout(() => setImportMsg(''), 4000)
        setShowImport(false)
        setTab('orders')
      } catch (err) {
        alert('Lỗi đọc file hoặc đồng bộ Sheet: ' + err.message)
      }
    }
    reader.readAsArrayBuffer(file)
  }

  function exportXLSX() {
    const data = filtered.map(o => ({
      'Ngày tháng': o.ngayThang, 'Tên KH': o.tenKH, 'Số điện thoại': o.soDienThoai,
      'Sản phẩm': o.sanPham, 'Thành tiền': o.thanhTien, 'Tiền cọc': o.tienCoc,
      'Còn lại': o.conLai, 'Ngày đặt': o.ngayDat, 'Ngày gửi hàng': o.ngayGuiHang,
      'Giao thợ may': o.giaoThoMay, 'Thợ may trả': o.thoMayTra,
      'Giao thợ thêu': o.giaoThoTheu, 'Thợ thêu trả': o.thoTheuTra, 'Trạng thái': o.trangThai
    }))
    const ws = XLSX.utils.json_to_sheet(data)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Đơn Hàng')
    XLSX.writeFile(wb, `TamAnh_DonHang_${new Date().toLocaleDateString('vi-VN').replace(/\//g,'-')}.xlsx`)
  }

  const filtered = useMemo(() => {
    let list = orders
    if (statusFilter !== 'Tất cả') list = list.filter(o => o.trangThai === statusFilter)
    if (search) {
      const q = search.toLowerCase()
      list = list.filter(o =>
        (o.tenKH||'').toLowerCase().includes(q) ||
        (o.soDienThoai||'').includes(q) ||
        (o.sanPham||'').toLowerCase().includes(q)
      )
    }
    return list
  }, [orders, search, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const pageData = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  const stats = useMemo(() => {
    const total = orders.length
    const done = orders.filter(o => o.trangThai === 'Hoàn thành').length
    const pending = orders.filter(o => ['Mới', 'Đang xử lý', 'Đã giao'].includes(o.trangThai)).length
    const revenue = orders.reduce((s, o) => {
      const v = parseFloat(String(o.thanhTien).replace(/[^\d.]/g, ''))
      return s + (isNaN(v) ? 0 : v)
    }, 0)
    return { total, done, pending, revenue }
  }, [orders])

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <h1>✦ Tâm Anh</h1>
          <p>Quản lý đơn hàng{useSheets ? ' · Google Sheet' : ''}</p>
        </div>
        <nav className="sidebar-nav">
          {[
            { id: 'orders', icon: '📋', label: 'Đơn hàng' },
            { id: 'import', icon: '📥', label: 'Nhập dữ liệu' },
          ].map(item => (
            <button key={item.id} className={`nav-item ${tab === item.id ? 'active' : ''}`} onClick={() => setTab(item.id)}>
              <span className="nav-icon">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>
      </aside>

      <main className="main">
        {sheetError && (
          <div style={{ background: 'rgba(220, 53, 69, 0.12)', color: 'var(--red)', padding: '10px 16px', borderRadius: 8, marginBottom: 16, fontSize: 13.5, fontWeight: 500 }}>
            {sheetError}
          </div>
        )}
        {syncing && (
          <div style={{ background: 'var(--surface2)', color: 'var(--text2)', padding: '8px 16px', borderRadius: 8, marginBottom: 16, fontSize: 13 }}>
            Đang đồng bộ Google Sheet…
          </div>
        )}
        {importMsg && (
          <div style={{ background: 'var(--green-light)', color: 'var(--green)', padding: '10px 16px', borderRadius: 8, marginBottom: 16, fontSize: 13.5, fontWeight: 500 }}>
            {importMsg}
          </div>
        )}

        {tab === 'orders' && (
          <>
            {sheetLoading && (
              <div className="page-header" style={{ opacity: 0.85 }}>
                <h2>Đang tải dữ liệu từ Google Sheet…</h2>
              </div>
            )}
            <div className="page-header" style={{ display: sheetLoading ? 'none' : undefined }}>
              <h2>Danh sách đơn hàng</h2>
              <p>Quản lý toàn bộ đơn hàng may & thêu</p>
            </div>

            <div className="stats-row" style={{ display: sheetLoading ? 'none' : undefined }}>
              <div className="stat-card">
                <div className="stat-label">Tổng đơn</div>
                <div className="stat-val">{stats.total}</div>
              </div>
              <div className="stat-card stat-accent">
                <div className="stat-label">Đang xử lý</div>
                <div className="stat-val">{stats.pending}</div>
              </div>
              <div className="stat-card stat-green">
                <div className="stat-label">Hoàn thành</div>
                <div className="stat-val">{stats.done}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Doanh thu</div>
                <div className="stat-val" style={{ fontSize: 20 }}>{stats.revenue > 0 ? (stats.revenue / 1000000).toFixed(1) + 'M' : '—'}</div>
              </div>
            </div>

            <div className="filter-chips" style={{ display: sheetLoading ? 'none' : undefined }}>
              {['Tất cả', ...STATUS_OPTIONS].map(s => (
                <button key={s} className={`chip ${statusFilter === s ? 'active' : ''}`} onClick={() => { setStatusFilter(s); setPage(1) }}>{s}</button>
              ))}
            </div>

            <div className="toolbar" style={{ display: sheetLoading ? 'none' : undefined }}>
              <div className="toolbar-search">
                <span className="search-icon">🔍</span>
                <input placeholder="Tìm tên KH, SĐT, sản phẩm..." value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} />
              </div>
              <button className="btn" onClick={exportXLSX}>📤 Xuất Excel</button>
              <button className="btn btn-primary" onClick={openAdd}>+ Thêm đơn</button>
            </div>

            <div className="table-wrap" style={{ display: sheetLoading ? 'none' : undefined }}>
              <table>
                <thead>
                  <tr>
                    <th>Ngày đặt</th>
                    <th>Khách hàng</th>
                    <th>Sản phẩm</th>
                    <th>Thành tiền</th>
                    <th>Còn lại</th>
                    <th>Ngày giao</th>
                    <th>Trạng thái</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {pageData.length === 0 ? (
                    <tr><td colSpan={8}>
                      <div className="empty">
                        <div className="empty-icon">📭</div>
                        <p>{orders.length === 0 ? 'Chưa có đơn hàng. Thêm đơn hoặc nhập file Excel.' : 'Không tìm thấy đơn hàng phù hợp.'}</p>
                      </div>
                    </td></tr>
                  ) : pageData.map(o => (
                    <tr key={o.id}>
                      <td className="td-muted">{fmtDate(o.ngayDat) || fmtDate(o.ngayThang)}</td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{o.tenKH}</div>
                        <div style={{ fontSize: 12, color: 'var(--text3)' }}>{o.soDienThoai}</div>
                      </td>
                      <td>{o.sanPham}</td>
                      <td style={{ fontWeight: 500 }}>{fmtMoney(o.thanhTien)}</td>
                      <td style={{ color: o.conLai && parseFloat(String(o.conLai).replace(/\D/g,'')) > 0 ? 'var(--red)' : 'var(--green)', fontWeight: 500 }}>{fmtMoney(o.conLai)}</td>
                      <td className="td-muted">{fmtDate(o.ngayGuiHang)}</td>
                      <td><span className={`badge ${STATUS_CLASS[o.trangThai] || 'badge-new'}`}>{o.trangThai || 'Mới'}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-sm" onClick={() => openEdit(o)}>✏️</button>
                          <button className="btn btn-sm" onClick={() => deleteOrder(o.id)} style={{ color: 'var(--red)' }}>🗑</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {totalPages > 1 && (
                <div className="pagination">
                  <span className="page-info">{filtered.length} đơn</span>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                    <button key={p} className={`page-btn ${page === p ? 'active' : ''}`} onClick={() => setPage(p)}>{p}</button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'import' && (
          <>
            <div className="page-header">
              <h2>Nhập dữ liệu từ Excel</h2>
              <p>Import file .xlsx theo cấu trúc Quản Lý Khách Hàng Tâm Anh</p>
            </div>
            <div className="table-wrap" style={{ padding: 24 }}>
              <label className="import-area">
                <div style={{ fontSize: 36 }}>📂</div>
                <p>Kéo thả hoặc nhấn để chọn file Excel</p>
                <p className="sub">Hỗ trợ file .xlsx — đúng cấu trúc sheet "Đơn Hàng"</p>
                <input type="file" accept=".xlsx,.xls" style={{ display: 'none' }} onChange={handleImport} />
              </label>
              <div style={{ marginTop: 24, padding: '16px 20px', background: 'var(--surface2)', borderRadius: 8 }}>
                <p style={{ fontWeight: 600, marginBottom: 8, fontSize: 13 }}>Cấu trúc cột cần có trong file:</p>
                <p style={{ fontSize: 12.5, color: 'var(--text2)', lineHeight: 2 }}>
                  Ngày tháng • Tên KH • Số điện thoại • Sản phẩm • Thành tiền • Tiền cọc • Còn lại • Ngày đặt • Ngày gửi hàng • Giao thợ may • Thợ may trả • Giao thợ thêu • Thợ thêu trả • Trạng thái
                </p>
              </div>
              <div style={{ marginTop: 16, display: 'flex', gap: 10 }}>
                <button
                  className="btn"
                  onClick={async () => {
                    if (!confirm('Xoá toàn bộ dữ liệu?')) return
                    try {
                      await save([])
                      alert('Đã xoá toàn bộ dữ liệu')
                    } catch {
                      alert('Không xoá được trên Sheet.')
                    }
                  }}
                >
                  🗑 Xoá tất cả dữ liệu
                </button>
              </div>
            </div>
          </>
        )}
      </main>

      {showModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
          <div className="modal">
            <div className="modal-header">
              <h3>{editOrder !== null ? 'Sửa đơn hàng' : 'Thêm đơn hàng mới'}</h3>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="form-group">
                  <label>Tên khách hàng *</label>
                  <input value={form.tenKH} onChange={e => setForm(f => ({ ...f, tenKH: e.target.value }))} placeholder="Nguyễn Thị A" />
                </div>
                <div className="form-group">
                  <label>Số điện thoại</label>
                  <input value={form.soDienThoai} onChange={e => setForm(f => ({ ...f, soDienThoai: e.target.value }))} placeholder="0901 234 567" />
                </div>
                <div className="form-group full">
                  <label>Sản phẩm</label>
                  <input value={form.sanPham} onChange={e => setForm(f => ({ ...f, sanPham: e.target.value }))} placeholder="Áo dài, khăn thêu..." />
                </div>

                <div className="form-section">Tài chính</div>
                <div className="form-group">
                  <label>Thành tiền (VNĐ)</label>
                  <input value={form.thanhTien} onChange={e => setForm(f => ({ ...f, thanhTien: e.target.value }))} placeholder="500000" />
                </div>
                <div className="form-group">
                  <label>Tiền cọc</label>
                  <input value={form.tienCoc} onChange={e => setForm(f => ({ ...f, tienCoc: e.target.value }))} placeholder="200000" />
                </div>
                <div className="form-group">
                  <label>Còn lại</label>
                  <input value={form.conLai} onChange={e => setForm(f => ({ ...f, conLai: e.target.value }))} placeholder="300000" />
                </div>
                <div className="form-group">
                  <label>Trạng thái</label>
                  <select value={form.trangThai} onChange={e => setForm(f => ({ ...f, trangThai: e.target.value }))}>
                    {STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>

                <div className="form-section">Ngày tháng</div>
                <div className="form-group">
                  <label>Ngày đặt</label>
                  <input type="date" value={form.ngayDat} onChange={e => setForm(f => ({ ...f, ngayDat: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label>Ngày gửi hàng</label>
                  <input type="date" value={form.ngayGuiHang} onChange={e => setForm(f => ({ ...f, ngayGuiHang: e.target.value }))} />
                </div>

                <div className="form-section">Thợ may & Thêu</div>
                <div className="form-group">
                  <label>Giao thợ may</label>
                  <input value={form.giaoThoMay} onChange={e => setForm(f => ({ ...f, giaoThoMay: e.target.value }))} placeholder="Tên thợ may..." />
                </div>
                <div className="form-group">
                  <label>Thợ may trả</label>
                  <input type="date" value={form.thoMayTra} onChange={e => setForm(f => ({ ...f, thoMayTra: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label>Giao thợ thêu</label>
                  <input value={form.giaoThoTheu} onChange={e => setForm(f => ({ ...f, giaoThoTheu: e.target.value }))} placeholder="Tên thợ thêu..." />
                </div>
                <div className="form-group">
                  <label>Thợ thêu trả</label>
                  <input type="date" value={form.thoTheuTra} onChange={e => setForm(f => ({ ...f, thoTheuTra: e.target.value }))} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowModal(false)}>Huỷ</button>
              <button className="btn btn-primary" onClick={submitForm}>{editOrder !== null ? 'Lưu thay đổi' : 'Thêm đơn hàng'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
