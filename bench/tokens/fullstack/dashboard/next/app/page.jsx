'use client'
import { useState, useEffect, useCallback } from 'react'
import KpiCard from '../components/KpiCard'

export default function DashboardPage() {
  // part: filters
  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('id')
  const [page, setPage] = useState(1)
  // /part
  const [compact, setCompact] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [customer, setCustomer] = useState('')
  const [total, setTotal] = useState('')
  const [channel, setChannel] = useState('web')
  const [stats, setStats] = useState({ revenue: 0, orders: 0, pending: 0, conversionRate: 0 })
  const [rows, setRows] = useState([])
  const [lastPage, setLastPage] = useState(1)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    try { setCompact(JSON.parse(localStorage.getItem('dashboard_compact') || 'false')) } catch {}
  }, [])
  useEffect(() => {
    try { localStorage.setItem('dashboard_compact', JSON.stringify(compact)) } catch {}
  }, [compact])

  // part: filters
  useEffect(() => {
    const t = setTimeout(() => { setDebouncedQ(q); setPage(1) }, 300)
    return () => clearTimeout(t)
  }, [q])
  // /part

  const loadAll = useCallback(async () => {
    setLoading(true)
    const params = new URLSearchParams({ q: debouncedQ, status, sort, page: String(page) })
    const [sRes, oRes] = await Promise.all([fetch('/api/dashboard'), fetch('/api/orders?' + params)])
    if (sRes.ok) setStats(await sRes.json())
    if (oRes.ok) {
      const json = await oRes.json()
      setRows(json.data || [])
      setLastPage(json.last_page || 1)
    }
    setLoading(false)
  }, [debouncedQ, status, sort, page])

  useEffect(() => { loadAll() }, [loadAll])
  useEffect(() => {
    const id = setInterval(loadAll, 30000)
    return () => clearInterval(id)
  }, [loadAll])

  async function createOrder(e) {
    e.preventDefault()
    if (!customer.trim()) return
    await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_number: 'ORD-' + Date.now().toString().slice(-4),
        customer,
        total: Number(total) || 0,
        status: 'pending',
        channel,
      }),
    })
    setCustomer(''); setTotal(''); setShowForm(false)
    loadAll()
  }

  async function setOrderStatus(row, next) {
    await fetch('/api/orders/' + row.id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: next }),
    })
    loadAll()
  }

  async function remove(id) {
    await fetch('/api/orders/' + id, { method: 'DELETE' })
    loadAll()
  }

  return (
    <>
      <section className="kpis">
        <KpiCard label="Revenue" value={'$' + stats.revenue} hint="Paid orders" />
        <KpiCard label="Total Orders" value={String(stats.orders)} />
        <KpiCard label="Pending" value={String(stats.pending)} />
        <KpiCard label="Conversion" value={stats.conversionRate + '%'} />
      </section>

      {/* part: filters */}
      <section className="toolbar">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search orders..." />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
          <option value="all">All statuses</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="refunded">Refunded</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="id">Newest</option>
          <option value="total">Highest total</option>
        </select>
        <label><input type="checkbox" checked={compact} onChange={(e) => setCompact(e.target.checked)} /> Compact</label>
        <button onClick={() => setShowForm((v) => !v)}>New order</button>
      </section>
      {/* /part */}

      {showForm && (
        <form onSubmit={createOrder}>
          <input value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Customer" required />
          <input type="number" step="0.01" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="Total" required />
          <select value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="web">Web</option>
            <option value="mobile">Mobile</option>
            <option value="pos">POS</option>
          </select>
          <button>Save</button>
        </form>
      )}

      {loading && <p>Loading...</p>}
      <table className={compact ? 'compact' : ''}>
        <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Channel</th><th></th></tr></thead>
        <tbody>
          {rows.length ? rows.map((row) => (
            <tr key={row.id}>
              <td>{row.orderNumber}</td>
              <td>{row.customer}</td>
              <td>${row.total}</td>
              <td>
                <select value={row.status} onChange={(e) => setOrderStatus(row, e.target.value)}>
                  <option value="paid">paid</option>
                  <option value="pending">pending</option>
                  <option value="refunded">refunded</option>
                </select>
              </td>
              <td>{row.channel}</td>
              <td><button onClick={() => remove(row.id)}>Delete</button></td>
            </tr>
          )) : <tr><td colSpan={6}>No orders</td></tr>}
        </tbody>
      </table>

      {/* part: filters */}
      <nav>
        <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
        <span>Page {page} / {lastPage}</span>
        <button disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)}>Next</button>
      </nav>
      {/* /part */}
    </>
  )
}
