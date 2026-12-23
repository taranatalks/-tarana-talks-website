/**
 * Tarana Talks: Master CRM & Business Analytics
 * @OnlyCurrentDoc
 *
 * Keeps this spreadsheet up to date with the website, and sends back what you type in the
 * Meta Ad Spending, Direct Payments and Follow-ups tabs.
 *
 * To start: reload the spreadsheet, then choose Tarana Talks > Connect in the menu bar.
 * There is no password or key in this file. The Sheet key is kept in Script Properties.
 */
const SERVER = 'https://agouciguenpntsvtlbfp.supabase.co/functions/v1/shop/sync'
const ZONE = 'Asia/Kolkata'
const FIRST = 3 // data starts on row 3: row 1 says what the tab is, row 2 has the headings

const TYPE_NAMES = { ebooks: 'eBook', courses: 'Course', liveClasses: 'Live Class' }
const ORDER_STATUS = { initiated: 'Initiated', pending: 'Pending', successful: 'Successful', failed: 'Failed', abandoned: 'Abandoned', refunded: 'Refunded', partially_refunded: 'Partially Refunded', rejected: 'Rejected' }
const DIRECT_STATUS = ['Pending Verification', 'Verified', 'Rejected']
const FOLLOW_STATUS = ['Required', 'Contacted', 'Converted', 'Not interested']

/** Column kinds: text, money, count, percent, time, date. `edit` marks what you may type in. */
const TABS = {
  leads: {
    name: 'Master Customers', note: 'One row for each person. Filled in automatically.', key: 0,
    columns: [['Lead ID'], ['Customer Name'], ['Email'], ['Phone'], ['First Visit', 'time'], ['Last Activity', 'time'], ['Product Interested'], ['Product Category'], ['Checkout Status'], ['Payment Status'], ['Payment Method'], ['Acquisition Source'], ['Campaign'], ['UTM Source'], ['UTM Medium'], ['UTM Campaign'], ['Customer Type'], ['Follow-up Status'], ['Notes']],
  },
  transactions: {
    name: 'Transactions', note: 'One row for each payment attempt, including failed ones. Filled in automatically.', key: 0,
    columns: [['Transaction ID'], ['Lead ID'], ['Order ID'], ['Razorpay Payment ID'], ['Customer Name'], ['Customer Email'], ['Customer Phone'], ['Product Name'], ['Product ID'], ['Product Category'], ['Product Price', 'money'], ['Discount', 'money'], ['Final Amount', 'money'], ['Payment Method'], ['Payment Gateway'], ['Transaction Status'], ['Payment Initiated At', 'time'], ['Payment Completed At', 'time'], ['Refund Status'], ['Refund Amount', 'money'], ['Payment Reference'], ['Notes'], ['Gateway Fee', 'money']],
  },
  checkouts: {
    name: 'Checkout Activity', note: 'One row for each checkout, step by step. Filled in automatically.', key: 17,
    columns: [['Customer ID'], ['Customer Name'], ['Email'], ['Phone'], ['Product'], ['Product Price', 'money'], ['Purchase Button Clicked', 'time'], ['Checkout Started', 'time'], ['Razorpay Order Created'], ['Checkout Opened', 'time'], ['Payment Attempted', 'time'], ['Payment Completed', 'time'], ['Checkout Abandoned', 'time'], ['Payment Failed', 'time'], ['Last Activity', 'time'], ['Follow-up Required'], ['Follow-up Status'], ['Order ID']],
  },
  products: {
    name: 'Product Performance', note: 'All-time totals. Conversion is buyers divided by visitors to the product page. Filled in automatically.', key: 12,
    columns: [['Product Name'], ['Category'], ['Page Views', 'count'], ['Purchase Button Clicks', 'count'], ['Checkout Initiations', 'count'], ['Successful Purchases', 'count'], ['Failed Payments', 'count'], ['Abandoned Checkouts', 'count'], ['Total Revenue', 'money'], ['Conversion Rate', 'percent'], ['Refunds', 'money'], ['Net Revenue', 'money'], ['Product ID']],
  },
  ads: {
    name: 'Meta Ad Spending', note: 'Type here. Date, campaign and amount are needed. Use the exact campaign name from Meta. To remove a row, type YES in Remove.', key: 15, manual: true,
    columns: [['Date', 'date', 1], ['Campaign Name', 'text', 1], ['Ad Set', 'text', 1], ['Advertisement Name', 'text', 1], ['Product Promoted', 'text', 1], ['Amount Spent', 'money', 1], ['Impressions', 'count', 1], ['Reach', 'count', 1], ['Link Clicks', 'count', 1], ['Landing Page Views', 'count', 1], ['Initiate Checkout', 'count', 1], ['Purchases', 'count', 1], ['Reported Purchase Value', 'money', 1], ['Remove (type YES)', 'text', 1], ['Problem'], ['Entry ID'], ['Synced']],
  },
  direct: {
    name: 'Direct Payments', note: 'Type here for Google Pay QR and other UPI payments. Only rows you set to Verified count as revenue. Check the money in your account first.', key: 12, manual: true,
    columns: [['Customer Name', 'text', 1], ['Phone', 'text', 1], ['Email', 'text', 1], ['Product Purchased', 'text', 1], ['Amount Received', 'money', 1], ['UPI Transaction Reference', 'text', 1], ['Transaction Date', 'date', 1], ['Payment Screenshot/Reference', 'text', 1], ['Verification Status', 'text', 1], ['Notes', 'text', 1], ['Order ID'], ['Problem'], ['Entry ID'], ['Synced']],
  },
  followups: {
    name: 'Follow-ups', note: 'You may change Priority, Follow-up Status, Last Contacted, Next Follow-up Date and Notes. The rest is filled in automatically.', key: 12, manual: true,
    columns: [['Customer Name'], ['Phone'], ['Email'], ['Product'], ['Last Activity', 'time'], ['Reason'], ['Priority', 'text', 1], ['Follow-up Status', 'text', 1], ['Last Contacted', 'time', 1], ['Next Follow-up Date', 'date', 1], ['Notes', 'text', 1], ['Problem'], ['Entry ID'], ['Synced']],
  },
}
const FORMATS = { text: '@', money: '"₹"#,##0.00', count: '#,##0', percent: '0.0%', time: 'dd mmm yyyy, h:mm am/pm', date: 'dd mmm yyyy' }

// Menu ---------------------------------------------------------------------------------------

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Tarana Talks').addItem('Update now', 'updateNow').addSeparator().addItem('Connect', 'connect').addItem('Rebuild automatic tabs', 'rebuild').addToUi()
}

/** Asks for the Sheet key, prepares the tabs and starts the 5-minute updates. */
function connect() {
  const ui = SpreadsheetApp.getUi()
  const answer = ui.prompt('Connect to the website', 'Paste the Sheet key from your dashboard: CRM & Analytics > Connections > Create Sheet key.', ui.ButtonSet.OK_CANCEL)
  if (answer.getSelectedButton() !== ui.Button.OK) return
  const key = answer.getResponseText().trim()
  if (!key) return
  const props = PropertiesService.getScriptProperties()
  const old = props.getProperty('KEY')
  props.setProperty('KEY', key)
  try {
    props.deleteProperty('CURSOR')
    sync()
  } catch (error) {
    if (old) props.setProperty('KEY', old)
    else props.deleteProperty('KEY')
    ui.alert('Not connected', error.message, ui.ButtonSet.OK)
    return
  }
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'autoUpdate').forEach((t) => ScriptApp.deleteTrigger(t))
  ScriptApp.newTrigger('autoUpdate').timeBased().everyMinutes(5).create()
  ui.alert('Connected', 'The tabs are ready. They update by themselves every 5 minutes, even when this Sheet is closed.', ui.ButtonSet.OK)
}

function updateNow() {
  try {
    sync()
    SpreadsheetApp.getActiveSpreadsheet().toast('Everything is up to date.', 'Tarana Talks')
  } catch (error) {
    SpreadsheetApp.getUi().alert('Not updated', error.message, SpreadsheetApp.getUi().ButtonSet.OK)
  }
}

/** Reads every record again. What you typed in the manual tabs stays. */
function rebuild() {
  Object.keys(TABS).filter((k) => !TABS[k].manual).forEach((k) => {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TABS[k].name)
    if (sheet && sheet.getLastRow() >= FIRST) sheet.getRange(FIRST, 1, sheet.getLastRow() - FIRST + 1, TABS[k].columns.length).clearContent()
  })
  PropertiesService.getScriptProperties().deleteProperty('CURSOR')
  updateNow()
}

/** Runs every 5 minutes. A failure is written on the Summary tab and tried again next time. */
function autoUpdate() {
  try { sync() } catch (error) { console.error(error); writeStatus('Problem: ' + error.message + ' It will try again in 5 minutes. No records are lost.') }
}

// Sync ---------------------------------------------------------------------------------------

function sync() {
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(20000)) throw new Error('An update is already running. Try again in a minute.')
  try {
    const props = PropertiesService.getScriptProperties()
    if (!props.getProperty('KEY')) throw new Error('Choose Tarana Talks > Connect first.')
    if (prepareTabs()) props.deleteProperty('CURSOR') // a tab was missing, so fill it again
    const started = Date.now()
    let edits = collect()
    const held = edits.held // rows with a problem stay as you typed them
    let data
    do {
      data = request(props.getProperty('KEY'), props.getProperty('CURSOR'), edits.push)
      settle(edits, data.problems)
      data.problems.forEach((p) => { held[p.id] = 1 })
      edits = { push: {}, rows: [] }
      const free = (list) => list.filter((x) => !held[x.id])
      apply(Object.assign(data, { ads: free(data.ads), followups: free(data.followups), direct: free(data.orders.filter((o) => o.channel === 'direct')) }))
      SpreadsheetApp.flush()
      props.setProperty('CURSOR', data.cursor) // only after the rows are written
    } while (data.more && Date.now() - started < 200000)
    fillReport(data.report)
    writeStatus('Working. Last updated ' + Utilities.formatDate(new Date(), ZONE, 'd MMM yyyy, h:mm a'))
  } finally {
    lock.releaseLock()
  }
}

function request(key, since, push) {
  const body = { push, sheet_url: SpreadsheetApp.getActiveSpreadsheet().getUrl() }
  if (since) body.since = since
  let response
  for (let attempt = 1; ; attempt++) {
    try {
      response = UrlFetchApp.fetch(SERVER, { method: 'post', contentType: 'application/json', headers: { 'x-sheets-key': key }, payload: JSON.stringify(body), muteHttpExceptions: true })
      if (response.getResponseCode() < 500) break
    } catch (error) {
      if (attempt === 3) throw new Error('The website could not be reached.')
    }
    if (attempt === 3) throw new Error('The website did not answer.')
    Utilities.sleep(2000 * attempt)
  }
  let data = {}
  try { data = JSON.parse(response.getContentText()) } catch (error) { /* handled below */ }
  if (response.getResponseCode() !== 200) throw new Error(data.error || 'The website refused the update (' + response.getResponseCode() + ').')
  return data
}

// What you typed -----------------------------------------------------------------------------

/** A row as plain text, for noticing what changed since the last update. */
const plain = (value) => (value instanceof Date ? Utilities.formatDate(value, ZONE, 'yyyy-MM-dd') : String(value === null || value === undefined ? '' : value).trim().replace(/^['+]+/, ''))
const number = (value) => { const t = plain(value).replace(/[₹,\s]/g, ''); if (!t) return null; const n = Number(t); return isNaN(n) || n < 0 ? undefined : n }
const day = (value) => { if (value instanceof Date) return plain(value); const t = plain(value); return !t ? null : /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : undefined }
const at = (tab, title) => tab.columns.findIndex((c) => c[0] === title)

function read(tab) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tab.name)
  const n = sheet.getLastRow() - FIRST + 1
  return { sheet, rows: n > 0 ? sheet.getRange(FIRST, 1, n, tab.columns.length).getValues() : [] }
}

function collect() {
  const push = { ads: [], direct: [], followups: [] }
  const rows = []
  const held = {}
  Object.keys(push).forEach((kind) => {
    const tab = TABS[kind]
    const typed = tab.columns.map((c, i) => (c[2] ? i : -1)).filter((i) => i >= 0)
    const problem = at(tab, 'Problem')
    const synced = at(tab, 'Synced')
    const { sheet, rows: values } = read(tab)
    const seen = {}
    values.forEach((row, i) => {
      const now = typed.map((c) => plain(row[c]))
      if (now.every((v) => !v)) return
      const line = FIRST + i
      const say = (text) => { if (text) held[plain(row[tab.key])] = 1; if (plain(row[problem]) !== text) sheet.getRange(line, problem + 1).setValue(text) }
      let id = plain(row[tab.key])
      let before = null
      if (id && !seen[id]) { try { before = JSON.parse(row[synced]) } catch (error) { before = null } }
      if (id && seen[id]) { id = ''; row[synced] = '' } // a copied row is a new entry
      if (before && JSON.stringify(before) === JSON.stringify(now)) { seen[id] = 1; say(''); return }
      const get = (title) => row[at(tab, title)]
      let item
      if (kind === 'ads') {
        item = { date: day(get('Date')), campaign: plain(get('Campaign Name')), ad_set: plain(get('Ad Set')), ad_name: plain(get('Advertisement Name')), product: plain(get('Product Promoted')), amount: number(get('Amount Spent')), impressions: number(get('Impressions')), reach: number(get('Reach')), link_clicks: number(get('Link Clicks')), landing_views: number(get('Landing Page Views')), checkouts: number(get('Initiate Checkout')), purchases: number(get('Purchases')), purchase_value: number(get('Reported Purchase Value')), deleted: /^yes$/i.test(plain(get('Remove (type YES)'))) }
        if (!item.date || !item.campaign || item.amount === null || item.amount === undefined) { seen[id] = 1; return say('Add a date, campaign name and amount.') }
        if (Object.values(item).includes(undefined)) { seen[id] = 1; return say('Use plain numbers.') }
      } else if (kind === 'direct') {
        const status = plain(get('Verification Status')) || DIRECT_STATUS[0]
        if (before) {
          // The amount, customer and product are fixed once recorded. Only the decision can change.
          const s = typed.indexOf(at(tab, 'Verification Status'))
          const free = [s, typed.indexOf(at(tab, 'Payment Screenshot/Reference'))]
          const wrong = typed.filter((c, k) => !free.includes(k) && now[k] !== before[k])
          seen[id] = 1
          if (wrong.length) return say('Already recorded, so only Verification Status can change. Undo your edit. For a wrong entry, set it to Rejected and add a new row.')
          if (now[s] === before[s]) { sheet.getRange(line, synced + 1).setValue(JSON.stringify(now)); return }
          if (status === DIRECT_STATUS[0]) return say('A decided payment can be Verified or Rejected.')
        }
        item = { name: plain(get('Customer Name')), phone: plain(get('Phone')), email: plain(get('Email')), product_title: plain(get('Product Purchased')), amount: number(get('Amount Received')), reference: plain(get('UPI Transaction Reference')), date: day(get('Transaction Date')), notes: plain(get('Notes')), status }
        if (!item.name || !item.product_title || !item.amount || !item.date || !(item.phone || item.email)) { seen[id] = 1; return say('Add a name, phone or email, product, amount and date.') }
      } else {
        if (!id || !before) return say('Add new enquiries in the dashboard, under Needs follow-up.')
        const contacted = get('Last Contacted')
        item = { status: plain(get('Follow-up Status')), priority: plain(get('Priority')) || 'Normal', last_contacted: contacted instanceof Date ? contacted.toISOString() : null, next_date: day(get('Next Follow-up Date')), notes: plain(get('Notes')) }
        if (!FOLLOW_STATUS.includes(item.status) || item.next_date === undefined) { seen[id] = 1; return say('Check the status and dates in this row.') }
      }
      if (!id) {
        id = Utilities.getUuid()
        sheet.getRange(line, tab.key + 1).setValue(id) // saved first, so a retry never adds it twice
      }
      seen[id] = 1
      item.id = id
      push[kind].push(item)
      rows.push({ sheet, line, id, problem: problem + 1, synced: synced + 1, now })
    })
  })
  SpreadsheetApp.flush()
  return { push, rows, held }
}

/** Marks accepted rows as synced, and writes the reason beside any the website did not accept. */
function settle(edits, problems) {
  const reasons = {}
  ;(problems || []).forEach((p) => { reasons[p.id] = p.message })
  edits.rows.forEach((r) => {
    r.sheet.getRange(r.line, r.problem).setValue(safe(reasons[r.id] || ''))
    if (!reasons[r.id]) r.sheet.getRange(r.line, r.synced).setValue(JSON.stringify(r.now))
  })
}

// What the website sends ---------------------------------------------------------------------

/** Text that starts like a formula is stored as text, so a customer cannot run one here. */
const safe = (value) => (typeof value === 'string' && /^[=+\-@\t\r]/.test(value) && !/^\+\d{8,15}$/.test(value) ? "'" + value : value === null || value === undefined ? '' : value)
const time = (value) => (value ? new Date(value) : '')
const dateOnly = (value) => (value ? new Date(value + 'T00:00:00+05:30') : '')
const methodName = (o, method) => (o.channel === 'direct' ? 'Direct UPI / GPay' : { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', emi: 'EMI', paylater: 'Pay later' }[method] || method || '')
const paid = (o) => Boolean(o.paid_at)

function leadRow(l) {
  const o = l.last_order
  const done = o && ['successful', 'refunded', 'partially_refunded'].includes(o.status)
  const checkout = !o ? 'Not Started' : done ? 'Completed' : o.status === 'abandoned' ? 'Abandoned' : 'Initiated'
  const payment = !o ? '' : o.status === 'refunded' ? 'Refunded' : done ? 'Successful' : ['failed', 'rejected'].includes(o.status) ? 'Failed' : 'Pending'
  return [l.code, l.name, l.email, l.phone, time(l.first_visit), time(l.last_activity), l.product_title, TYPE_NAMES[l.product_type], checkout, payment, !o ? '' : o.channel === 'direct' ? 'Direct UPI / GPay' : 'Razorpay', l.source, l.utm_campaign, l.utm_source, l.utm_medium, l.utm_campaign, l.orders > 1 ? 'Returning' : 'New', !l.followup || l.followup === 'Not interested' ? 'Not Required' : l.followup, l.notes]
}

function transactionRows(o) {
  const attempts = o.payments.length ? o.payments : [null]
  return attempts.map((p, i) => {
    const last = i === attempts.length - 1
    const settled = p ? p.status === 'captured' : paid(o)
    const status = p && p.status === 'failed' ? 'Failed' : settled || last ? ORDER_STATUS[o.status] : 'Pending'
    const refunded = settled ? Number(o.amount_refunded) : 0
    return [o.code + '-' + (i + 1), o.lead, o.code, p ? p.id : '', o.customer_name, o.customer_email, o.customer_phone, o.product_title, o.product_id, TYPE_NAMES[o.product_type], Number(o.list_price), Number(o.discount), Number(o.amount), methodName(o, p ? p.method : o.method), o.channel === 'direct' ? 'None' : 'Razorpay', status,
      time(p ? p.attempted_at : o.created_at), settled ? time((p && p.captured_at) || o.paid_at) : '', !refunded ? 'None' : refunded >= Number(o.amount_paid) ? 'Refunded' : 'Partially Refunded', refunded, o.reference || o.razorpay_order_id, [p && p.error, settled && o.refund_ids && 'Refund ' + o.refund_ids, o.notes].filter(Boolean).join('. '), Number((p && p.fee) || 0)]
  })
}

function checkoutRow(o) {
  const f = o.followup && o.followup.status
  return [o.lead, o.customer_name, o.customer_email, o.customer_phone, o.product_title, Number(o.amount), time(o.clicked_at), time(o.created_at), o.razorpay_order_id ? 'Yes' : 'No', time(o.opened_at), time(o.attempted_at), time(o.paid_at), o.status === 'abandoned' ? time(o.abandoned_at) : '', time(o.failed_at), time(o.last_activity), f === 'Required' ? 'Yes' : 'No', f || 'Not Required', o.code]
}

function apply(data) {
  upsert(TABS.leads, data.leads.map(leadRow))
  upsert(TABS.transactions, [].concat(...data.orders.map(transactionRows)))
  upsert(TABS.checkouts, data.orders.filter((o) => o.channel === 'razorpay').map(checkoutRow))
  upsert(TABS.ads, data.ads.filter((a) => !a.deleted).map((a) => [dateOnly(a.spend_date), a.campaign, a.ad_set, a.ad_name, a.product_title, Number(a.amount), a.impressions, a.reach, a.link_clicks, a.landing_views, a.checkouts, a.purchases, a.purchase_value, '', '', a.id]), data.ads.filter((a) => a.deleted).map((a) => a.id))
  upsert(TABS.direct, data.direct.map((o) => [o.customer_name, o.customer_phone, o.customer_email, o.product_title, Number(o.amount), o.reference, dateOnly(Utilities.formatDate(new Date(o.paid_at || o.created_at), ZONE, 'yyyy-MM-dd')), undefined, paid(o) ? 'Verified' : o.status === 'rejected' ? 'Rejected' : DIRECT_STATUS[0], o.notes, o.code, '', o.id]))
  upsert(TABS.followups, data.followups.map((f) => [f.name, f.phone, f.email, f.product_title, time(f.activity), f.reason, f.priority, f.status, time(f.last_contacted), dateOnly(f.next_date), f.notes, '', f.id]))
}

/** Updates rows by their ID wherever they are, so sorting a tab is fine. Adds the new ones below. */
function upsert(tab, incoming, removed) {
  if (!incoming.length && !(removed && removed.length)) return
  const { sheet, rows } = read(tab)
  const width = tab.columns.length
  const typed = tab.columns.map((c, i) => (c[2] ? i : -1)).filter((i) => i >= 0)
  const lines = {}
  rows.forEach((r, i) => { const id = plain(r[tab.key]); if (id) lines[id] = i })
  const changed = []
  const added = []
  incoming.forEach((row) => {
    const found = lines[row[tab.key]]
    const old = found === undefined ? null : rows[found]
    const next = row.map((v, i) => (v === undefined && old ? old[i] : v === null || v === undefined ? '' : v))
    if (tab.manual) next.push(JSON.stringify(typed.map((c) => plain(next[c]))))
    while (next.length < width) next.push('')
    const line = next.map(safe)
    if (old) { rows[found] = line; changed.push(found) } else { lines[row[tab.key]] = rows.push(line) - 1; added.push(line) }
  })
  const start = rows.length - added.length
  if (changed.length > 40) sheet.getRange(FIRST, 1, start, width).setValues(rows.slice(0, start).map((r) => r.map(safe)))
  else changed.filter((i) => i < start).forEach((i) => sheet.getRange(FIRST + i, 1, 1, width).setValues([rows[i]]))
  if (added.length) {
    const need = FIRST + rows.length - 1 - sheet.getMaxRows()
    if (need > 0) { sheet.insertRowsAfter(sheet.getMaxRows(), need + 200); decorate(sheet, tab) }
    sheet.getRange(FIRST + start, 1, added.length, width).setValues(rows.slice(start))
  }
  ;(removed || []).map((id) => lines[id]).filter((i) => i !== undefined).sort((a, b) => b - a).forEach((i) => sheet.deleteRow(FIRST + i))
}

function fillReport(r) {
  upsert(TABS.products, r.products.map((p) => [p.title, TYPE_NAMES[p.type], p.views, p.clicks, p.checkouts, p.purchases, p.failed, p.abandoned, Number(p.gross), p.visitors ? p.buyers / p.visitors : '', Number(p.refunds), p.gross - p.refunds, p.id]))
  const net = r.gross - r.refunds
  const share = (a, b) => (b > 0 ? a / b : 'No data yet')
  const list = [
    ['Total leads', r.leads, 'count'], ['Total customers', r.customers, 'count'], ['Successful purchases', r.purchases, 'count'], ['Failed payments', r.failed, 'count'], ['Abandoned checkouts', r.abandoned, 'count'],
    ['Direct payments waiting for you to verify', r.to_verify, 'count'], ['Follow-ups waiting', r.followups, 'count'],
    ['Gross revenue', Number(r.gross), 'money'], ['Refunds', Number(r.refunds), 'money'], ['Net revenue', net, 'money'], ['Advertising spend', Number(r.ad_spend), 'money'], ['Net revenue after ad spend (not profit)', net - r.ad_spend, 'money'], ['Razorpay fees', Number(r.fees), 'money'],
    ['Revenue from Meta ads', Number(r.ad_revenue), 'money'], ['ROAS (ad revenue ÷ ad spend)', share(r.ad_revenue, r.ad_spend), 'ratio'], ['Cost per purchase from ads', share(r.ad_spend, r.ad_purchases), 'money'],
    ['Checkout conversion (paid ÷ opened)', share(r.checkouts_paid, r.checkouts), 'percent'], ['Leads who bought', share(r.leads_bought, r.leads), 'percent'], ['Abandoned checkout rate', share(r.checkouts_left, r.checkouts_settled), 'percent'],
  ]
  const range = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Summary').getRange(5, 1, list.length, 2)
  range.setValues(list.map((l) => [l[0], l[1]]))
  range.setNumberFormats(list.map((l) => ['@', l[2] === 'ratio' ? '0.00"x"' : FORMATS[l[2]]]))
}

function writeStatus(text) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Summary')
  if (sheet) sheet.getRange(2, 1).setValue(text)
}

// Tabs ---------------------------------------------------------------------------------------

/** Creates what is missing. Returns true when a tab had to be made. */
function prepareTabs() {
  const book = SpreadsheetApp.getActiveSpreadsheet()
  if (book.getSpreadsheetTimeZone() !== ZONE) book.setSpreadsheetTimeZone(ZONE)
  if (book.getSpreadsheetLocale() !== 'en_IN') book.setSpreadsheetLocale('en_IN')
  let made = false
  if (!book.getSheetByName('Summary')) {
    const s = book.insertSheet('Summary', 0)
    s.getRange(1, 1).setValue('Tarana Talks: Master CRM & Business Analytics').setFontSize(16).setFontWeight('bold').setFontColor('#463561')
    s.getRange(4, 1, 1, 2).setValues([['All-time figures', 'Value']]).setFontWeight('bold').setBackground('#463561').setFontColor('#ffffff')
    s.getRange(26, 1, 3, 1).setValues([['Type only in Meta Ad Spending, Direct Payments and Follow-ups. The other tabs are filled in for you.'], ['This spreadsheet holds customer details. Share it only with people who need them.'], ['For figures by date, open CRM & Analytics in your website dashboard.']])
    s.setColumnWidth(1, 430).setColumnWidth(2, 170).setHiddenGridlines(true)
    s.getRange(5, 2, 20, 1).setHorizontalAlignment('right')
    s.protect().setDescription('Filled in automatically').setWarningOnly(true)
    made = true
  }
  Object.keys(TABS).forEach((kind) => {
    const tab = TABS[kind]
    if (book.getSheetByName(tab.name)) return
    const sheet = book.insertSheet(tab.name, book.getNumSheets())
    const width = tab.columns.length
    if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns())
    sheet.getRange(1, 1).setValue(tab.note).setFontColor('#6a6278')
    sheet.getRange(2, 1, 1, width).setValues([tab.columns.map((c) => c[0])]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#463561')
    sheet.setFrozenRows(2)
    tab.columns.forEach((c, i) => sheet.setColumnWidth(i + 1, /Name|Email|Product$|Product |Notes|Reference|Problem|Interested/.test(c[0]) ? 200 : 140))
    decorate(sheet, tab)
    if (tab.manual) {
      tab.columns.forEach((c, i) => { if (c[2]) sheet.getRange(2, i + 1).setBackground('#dbad43').setFontColor('#29203a') })
      sheet.hideColumns(tab.key + 1, 2)
    } else {
      sheet.protect().setDescription('Filled in automatically').setWarningOnly(true)
    }
    made = true
  })
  const blank = book.getSheetByName('Sheet1')
  if (blank && blank.getLastRow() === 0 && book.getNumSheets() > 1) book.deleteSheet(blank)
  return made
}

function decorate(sheet, tab) {
  const n = sheet.getMaxRows() - FIRST + 1
  tab.columns.forEach((c, i) => sheet.getRange(FIRST, i + 1, n, 1).setNumberFormat(FORMATS[c[1] || 'text']))
  const choose = (title, list) => sheet.getRange(FIRST, at(tab, title) + 1, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).build())
  const dates = (title) => sheet.getRange(FIRST, at(tab, title) + 1, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).setHelpText('Type a date like 23/12/2026').build())
  if (tab === TABS.ads) dates('Date')
  if (tab === TABS.direct) { choose('Verification Status', DIRECT_STATUS); dates('Transaction Date') }
  if (tab === TABS.followups) { choose('Follow-up Status', FOLLOW_STATUS); choose('Priority', ['High', 'Normal', 'Low']); dates('Next Follow-up Date'); dates('Last Contacted') }
}
