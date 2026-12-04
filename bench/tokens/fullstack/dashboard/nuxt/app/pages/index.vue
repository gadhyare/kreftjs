<script setup>
definePageMeta({ middleware: 'auth' })

// part: filters
const q = ref('')
const debouncedQ = ref('')
const status = ref('all')
const sort = ref('id')
const page = ref(1)
// /part
const compact = ref(false)
const showForm = ref(false)
const customer = ref('')
const total = ref('')
const channel = ref('web')

onMounted(() => {
  try { compact.value = JSON.parse(localStorage.getItem('dashboard_compact') || 'false') } catch {}
})
watch(compact, (v) => {
  try { localStorage.setItem('dashboard_compact', JSON.stringify(v)) } catch {}
})

// part: filters
let timer = null
watch(q, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => { debouncedQ.value = v; page.value = 1 }, 300)
})
watch(status, () => { page.value = 1 })
// /part

const { data: summary, refresh: refreshSummary } = await useFetch('/api/dashboard')
const { data: orders, pending: loading, refresh: refreshOrders } = await useFetch('/api/orders', {
  query: computed(() => ({ q: debouncedQ.value, status: status.value, sort: sort.value, page: page.value })),
})

const stats = computed(() => summary.value || { revenue: 0, orders: 0, pending: 0, conversionRate: 0 })
const rows = computed(() => orders.value?.data || [])
const lastPage = computed(() => orders.value?.last_page || 1)

let pollId = null
onMounted(() => { pollId = setInterval(() => { refreshSummary(); refreshOrders() }, 30000) })
onUnmounted(() => { clearInterval(pollId); clearTimeout(timer) })

async function createOrder() {
  if (!customer.value.trim()) return
  await $fetch('/api/orders', {
    method: 'POST',
    body: {
      order_number: 'ORD-' + Date.now().toString().slice(-4),
      customer: customer.value,
      total: Number(total.value) || 0,
      status: 'pending',
      channel: channel.value,
    },
  })
  customer.value = ''; total.value = ''; showForm.value = false
  await Promise.all([refreshSummary(), refreshOrders()])
}

async function setStatus(row, next) {
  await $fetch('/api/orders/' + row.id, { method: 'PATCH', body: { status: next } })
  await Promise.all([refreshSummary(), refreshOrders()])
}

async function remove(id) {
  await $fetch('/api/orders/' + id, { method: 'DELETE' })
  await Promise.all([refreshSummary(), refreshOrders()])
}
</script>

<template>
  <section class="kpis">
    <KpiCard label="Revenue" :value="'$' + stats.revenue" hint="Paid orders" />
    <KpiCard label="Total Orders" :value="String(stats.orders)" />
    <KpiCard label="Pending" :value="String(stats.pending)" />
    <KpiCard label="Conversion" :value="stats.conversionRate + '%'" />
  </section>

  <!-- part: filters -->
  <section class="toolbar">
    <input v-model="q" placeholder="Search orders..." />
    <select v-model="status">
      <option value="all">All statuses</option>
      <option value="paid">Paid</option>
      <option value="pending">Pending</option>
      <option value="refunded">Refunded</option>
    </select>
    <select v-model="sort">
      <option value="id">Newest</option>
      <option value="total">Highest total</option>
    </select>
    <label><input type="checkbox" v-model="compact" /> Compact</label>
    <button @click="showForm = !showForm">New order</button>
  </section>
  <!-- /part -->

  <form v-if="showForm" @submit.prevent="createOrder">
    <input v-model="customer" placeholder="Customer" required />
    <input type="number" step="0.01" v-model="total" placeholder="Total" required />
    <select v-model="channel">
      <option value="web">Web</option>
      <option value="mobile">Mobile</option>
      <option value="pos">POS</option>
    </select>
    <button>Save</button>
  </form>

  <p v-if="loading">Loading...</p>
  <table :class="{ compact }">
    <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Channel</th><th></th></tr></thead>
    <tbody>
      <tr v-for="row in rows" :key="row.id">
        <td>{{ row.orderNumber }}</td>
        <td>{{ row.customer }}</td>
        <td>${{ row.total }}</td>
        <td>
          <select :value="row.status" @change="setStatus(row, $event.target.value)">
            <option value="paid">paid</option>
            <option value="pending">pending</option>
            <option value="refunded">refunded</option>
          </select>
        </td>
        <td>{{ row.channel }}</td>
        <td><button @click="remove(row.id)">Delete</button></td>
      </tr>
      <tr v-if="!rows.length"><td colspan="6">No orders</td></tr>
    </tbody>
  </table>

  <!-- part: filters -->
  <nav>
    <button :disabled="page <= 1" @click="page--">Prev</button>
    <span>Page {{ page }} / {{ lastPage }}</span>
    <button :disabled="page >= lastPage" @click="page++">Next</button>
  </nav>
  <!-- /part -->
</template>
