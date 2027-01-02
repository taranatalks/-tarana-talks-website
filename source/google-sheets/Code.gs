/**
 * Tarana Talks: Master CRM & Business Analytics
 * @OnlyCurrentDoc
 *
 * Keeps this spreadsheet up to date with the website, and sends back what you type in the
 * Meta Ad Spending, Direct Payments, Follow-ups and Reviews tabs. It also sends the delivery and enrolment
 * emails from this Google account, once the website has confirmed a payment. Photos and videos from
 * customer reviews are kept in this account's Google Drive, in the folder "Tarana Talks Reviews".
 *
 * To start: reload the spreadsheet, then choose Tarana Talks > Connect in the menu bar.
 * There is no password or key in this file. The Sheet key is kept in Script Properties.
 */
const SERVER = 'https://agouciguenpntsvtlbfp.supabase.co/functions/v1/shop/sync'
const ZONE = 'Asia/Kolkata'
const VERSION = 5
const FIRST = 3 // data starts on row 3: row 1 says what the tab is, row 2 has the headings

const TYPE_NAMES = { ebooks: 'eBook', courses: 'Course', liveClasses: 'Live Class', combos: 'Combo' }
const ORDER_STATUS = { initiated: 'Initiated', pending: 'Pending', successful: 'Successful', failed: 'Failed', abandoned: 'Abandoned', refunded: 'Refunded', partially_refunded: 'Partially Refunded', rejected: 'Rejected' }
const DIRECT_STATUS = ['Pending Verification', 'Verified', 'Rejected']
const REVIEW_STATUS = ['Pending', 'Approved', 'Hidden', 'Deleted']
const FOLLOW_STATUS = ['Required', 'Contacted', 'Converted', 'Not interested']

/**
 * Column kinds: text, money, count, percent, ratio, time, date. A 1 marks what you may type in.
 * `had` is how many columns the first version of this script made. Newer columns are only ever added after those.
 */
const TABS = {
  leads: {
    name: 'Master Customers', note: 'One row for each person. Filled in automatically.', key: 0, had: 19,
    columns: [['Lead ID'], ['Customer Name'], ['Email'], ['Phone'], ['First Visit', 'time'], ['Last Activity', 'time'], ['Product Interested'], ['Product Category'], ['Checkout Status'], ['Payment Status'], ['Payment Method'], ['Acquisition Source'], ['Campaign'], ['UTM Source'], ['UTM Medium'], ['UTM Campaign'], ['Customer Type'], ['Follow-up Status'], ['Notes']],
  },
  transactions: {
    name: 'Transactions', note: 'One row for each payment attempt, including failed ones. Archived rows stay here but count in no figure. Filled in automatically.', key: 0, had: 23,
    columns: [['Transaction ID'], ['Lead ID'], ['Order ID'], ['Razorpay Payment ID'], ['Customer Name'], ['Customer Email'], ['Customer Phone'], ['Product Name'], ['Product ID'], ['Product Category'], ['Product Price', 'money'], ['Discount', 'money'], ['Final Amount', 'money'], ['Payment Method'], ['Payment Gateway'], ['Transaction Status'], ['Payment Initiated At', 'time'], ['Payment Completed At', 'time'], ['Refund Status'], ['Refund Amount', 'money'], ['Payment Reference'], ['Notes'], ['Gateway Fee', 'money'],
      ['Record Status'], ['Archived At', 'time'], ['Archived By'], ['Archive Reason'], ['Restored At', 'time'], ['Restored By'], ['Razorpay Charges (2.5% + GST)', 'money'], ['Purchased Language']],
  },
  checkouts: {
    name: 'Checkout Activity', note: 'One row for each checkout, step by step. Filled in automatically.', key: 17, had: 18,
    columns: [['Customer ID'], ['Customer Name'], ['Email'], ['Phone'], ['Product'], ['Product Price', 'money'], ['Purchase Button Clicked', 'time'], ['Checkout Started', 'time'], ['Razorpay Order Created'], ['Checkout Opened', 'time'], ['Payment Attempted', 'time'], ['Payment Completed', 'time'], ['Checkout Abandoned', 'time'], ['Payment Failed', 'time'], ['Last Activity', 'time'], ['Follow-up Required'], ['Follow-up Status'], ['Order ID'], ['Record Status']],
  },
  products: {
    name: 'Product Performance', note: 'All-time totals, without archived transactions. Net after ad spend is not profit. Filled in automatically.', key: 12, had: 13,
    columns: [['Product Name'], ['Category'], ['Page Views', 'count'], ['Purchase Button Clicks', 'count'], ['Checkout Initiations', 'count'], ['Successful Purchases', 'count'], ['Failed Payments', 'count'], ['Abandoned Checkouts', 'count'], ['Total Revenue', 'money'], ['Conversion Rate', 'percent'], ['Refunds', 'money'], ['Net Revenue', 'money'], ['Product ID'],
      ['Meta Ad Spend (Excluding GST)', 'money'], ['GST on Ad Spend', 'money'], ['Total Ad Spend (Including GST)', 'money'], ['Revenue From Meta Ads', 'money'], ['ROAS', 'ratio'], ['ROAS Basis'], ['Razorpay Charges (2.5% + GST)', 'money'], ['Net After Ad Spend and Charges', 'money']],
  },
  ads: {
    name: 'Meta Ad Spending', note: 'Type here, one row for each amount. A date is needed, and either the amount without GST or the total with GST. The other figures are worked out for you. Use your exact product name. To remove a row from the totals, type YES in Remove.', key: 15, had: 17, manual: true,
    columns: [['Date', 'date', 1], ['Campaign Name', 'text', 1], ['Ad Set', 'text', 1], ['Advertisement Name', 'text', 1], ['Product Promoted', 'text', 1], ['Amount Spent (Excluding GST)', 'money', 1], ['Impressions', 'count', 1], ['Reach', 'count', 1], ['Link Clicks', 'count', 1], ['Landing Page Views', 'count', 1], ['Initiate Checkout', 'count', 1], ['Purchases', 'count', 1], ['Reported Purchase Value', 'money', 1], ['Remove (type YES)', 'text', 1], ['Problem'], ['Entry ID'], ['Synced'],
      ['Notes', 'text', 1], ['GST Rate', 'percent'], ['GST Amount', 'money'], ['Total Ad Spend (Including GST)', 'money', 1], ['Product ID'], ['Created At', 'time'], ['Updated At', 'time'], ['Record Status']],
  },
  direct: {
    name: 'Direct Payments', note: 'Type here for Google Pay QR and other UPI payments. For an eBook sold in two languages, add the language to the name, for example Alankaar eBook (Hindi). Only rows you set to Verified count as revenue. Check the money in your account first.', key: 12, had: 14, manual: true,
    columns: [['Customer Name', 'text', 1], ['Phone', 'text', 1], ['Email', 'text', 1], ['Product Purchased', 'text', 1], ['Amount Received', 'money', 1], ['UPI Transaction Reference', 'text', 1], ['Transaction Date', 'date', 1], ['Payment Screenshot/Reference', 'text', 1], ['Verification Status', 'text', 1], ['Notes', 'text', 1], ['Order ID'], ['Problem'], ['Entry ID'], ['Synced'], ['Record Status']],
  },
  followups: {
    name: 'Follow-ups', note: 'You may change Priority, Follow-up Status, Last Contacted, Next Follow-up Date and Notes. The rest is filled in automatically.', key: 12, had: 14, manual: true,
    columns: [['Customer Name'], ['Phone'], ['Email'], ['Product'], ['Last Activity', 'time'], ['Reason'], ['Priority', 'text', 1], ['Follow-up Status', 'text', 1], ['Last Contacted', 'time', 1], ['Next Follow-up Date', 'date', 1], ['Notes', 'text', 1], ['Problem'], ['Entry ID'], ['Synced'], ['Record Status']],
  },
}
const auto = { // same shape as above, kept apart because these two came with version 3
  deliveries: {
    name: 'Digital Deliveries', note: 'One row for each paid eBook or course, with its email. Send again from the dashboard, under Transactions. Filled in automatically.', key: 0, had: 14,
    columns: [['Delivery ID'], ['Order ID'], ['Customer ID'], ['Customer Name'], ['Customer Email'], ['Product ID'], ['Product Name'], ['Product Type'], ['Access Link'], ['Delivery Status'], ['Email Sent At', 'time'], ['Retry Count', 'count'], ['Error Message'], ['Last Attempt', 'time'], ['Purchased Language']],
  },
  enrolments: {
    name: 'Student Enrolments', note: 'One row for each paid place in a class. Send again from the dashboard, under Students. Filled in automatically.', key: 0, had: 20,
    columns: [['Enrolment ID'], ['Student ID'], ['Customer ID'], ['Customer Name'], ['Email'], ['Phone'], ['Batch ID'], ['Class Name'], ['Batch Name'], ['Instructor Name'], ['Payment Reference'], ['Razorpay Payment ID'], ['Amount Paid', 'money'], ['Payment Status'], ['Enrolment Status'], ['Enrolment Date', 'time'], ['Confirmation Email Status'], ['Confirmation Email Sent At', 'time'], ['Order ID'], ['Error Message']],
  },
}
// Came with version 4.
auto.reviews = {
  name: 'Reviews', note: 'Every customer review. Change Status to Approved to show one on the website, or Hidden to take it off. You may also type a Reply. Photos and videos are in your Google Drive.', key: 13, had: 15, manual: true,
  columns: [['Review ID'], ['Received', 'time'], ['Product Name'], ['Customer Name'], ['Place'], ['Email'], ['Rating (1 to 5)', 'count'], ['Review'], ['Photos and Videos'], ['Verified Buyer'], ['Status', 'text', 1], ['Reply', 'text', 1], ['Problem'], ['Entry ID'], ['Synced']],
}
Object.assign(TABS, auto)
const FORMATS = { text: '@', money: '"₹"#,##0.00', count: '#,##0', percent: '0.0%', ratio: '0.00"x"', time: 'dd mmm yyyy, h:mm am/pm', date: 'dd mmm yyyy' }

// Menu ---------------------------------------------------------------------------------------

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Tarana Talks').addItem('Update now', 'updateNow').addItem('Send me a test email', 'testEmail').addSeparator().addItem('Connect', 'connect').addItem('Allow Google Drive and email', 'allowGoogle').addItem('Rebuild automatic tabs', 'rebuild').addToUi()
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

/** Opens Google's permission window when something, such as Google Drive, is not allowed yet. Then it updates. */
function allowGoogle() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL)
  sync()
}

function updateNow() {
  try {
    sync()
    SpreadsheetApp.getActiveSpreadsheet().toast('Everything is up to date.', 'Tarana Talks')
  } catch (error) {
    SpreadsheetApp.getUi().alert('Not updated', error.message, SpreadsheetApp.getUi().ButtonSet.OK)
  }
}

/** Reads every record again, in place, so your own columns stay beside the right rows. */
let received = null
function rebuild() {
  received = {}
  PropertiesService.getScriptProperties().deleteProperty('CURSOR')
  updateNow()
  received = null
}
/** After a full read, takes out automatic rows the website no longer has. */
function prune() {
  Object.keys(TABS).filter((k) => !TABS[k].manual && received[TABS[k].name]).forEach((k) => {
    const { sheet, rows } = read(TABS[k])
    for (let i = rows.length - 1; i >= 0; i--) if (!received[TABS[k].name][plain(rows[i][TABS[k].key])]) sheet.deleteRow(FIRST + i)
  })
}

/** Runs every 5 minutes. A failure is written on the Summary tab and tried again next time. */
function autoUpdate() {
  try { sync() } catch (error) { console.error(error); writeStatus('Problem: ' + error.message + ' It will try again in 5 minutes. No records are lost.') }
}

// Emails -------------------------------------------------------------------------------------

const SENDER = { name: 'Tarana Talks', replyTo: 'contact@taranatalks.com' }

/** Also the moment Google asks you to allow this script to send email. */
function testEmail() {
  const ui = SpreadsheetApp.getUi()
  const to = Session.getEffectiveUser().getEmail()
  MailApp.sendEmail(Object.assign({ to, subject: 'Test email from Tarana Talks', body: 'Sending works. Customers get their emails from this address, and their replies go to ' + SENDER.replyTo + '.' }, SENDER))
  ui.alert('Test email sent', 'Look in the inbox of ' + to + '. ' + MailApp.getRemainingDailyQuota() + ' more emails can be sent today.', ui.ButtonSet.OK)
  updateNow()
}

/** How many emails Google still allows today, or null while sending is not allowed yet. */
function mailQuota() {
  try { return MailApp.getRemainingDailyQuota() } catch (error) { return null }
}
const stored = (name) => JSON.parse(PropertiesService.getScriptProperties().getProperty(name) || '[]')
const store = (name, value) => PropertiesService.getScriptProperties().setProperty(name, JSON.stringify(value))

/** Sends what the website handed over. Each result is written down at once, so a stopped run never sends an email twice. */
function deliver(mail) {
  const results = stored('MAILED')
  mail.forEach((m) => {
    const sent = stored('SENT')
    let result = { id: m.id, ok: true }
    if (!sent.includes(m.id)) {
      try {
        if (MailApp.getRemainingDailyQuota() < 1) result = { id: m.id, ok: false, quota: true }
        else {
          MailApp.sendEmail(Object.assign({ to: m.to, subject: m.subject, body: m.text, htmlBody: m.html }, SENDER))
          store('SENT', sent.concat(m.id).slice(-150))
        }
      } catch (error) {
        const message = String((error && error.message) || error)
        result = { id: m.id, ok: false, quota: /too many times/i.test(message), error: message.slice(0, 200) }
      }
    }
    results.push(result)
    store('MAILED', results.slice(-60))
  })
}

/** Opens each delivery link as a stranger would, to see whether a customer can. */
function checkLinks(list) {
  return list.map((item) => {
    const checks = {}
    item.urls.forEach((url) => {
      try {
        const answer = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true })
        const headers = answer.getHeaders()
        const code = answer.getResponseCode()
        checks[url] = code === 200 ? 'open' : /accounts\.google\.com|ServiceLogin/.test(String(headers.Location || headers.location || '')) || code === 401 || code === 403 ? 'private' : code === 404 ? 'missing' : code >= 300 && code < 400 ? 'open' : 'unknown'
      } catch (error) { checks[url] = 'unknown' }
    })
    return { id: item.id, checks }
  })
}

// Review photos and videos -------------------------------------------------------------------

/** The folder for one product, inside "Tarana Talks Reviews". Made the first time it is needed. */
function reviewFolder(product) {
  const props = PropertiesService.getScriptProperties()
  let main = null
  const id = props.getProperty('REVIEW_FOLDER')
  if (id) { try { main = DriveApp.getFolderById(id); if (main.isTrashed()) main = null } catch (error) { main = null } }
  if (!main) { main = DriveApp.createFolder('Tarana Talks Reviews'); props.setProperty('REVIEW_FOLDER', main.getId()) }
  const name = String(product || 'Other').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 100)
  const found = main.getFoldersByName(name)
  return found.hasNext() ? found.next() : main.createFolder(name)
}

/** Moves new files into Google Drive, opens approved ones to visitors, closes hidden ones, and bins deleted ones. */
function fileReviews(work) {
  const results = stored('FILED')
  const run = (job, item, action) => {
    let result
    try { result = Object.assign({ id: item.id, job }, action(item)) } catch (error) { result = { id: item.id, job, error: String((error && error.message) || error).slice(0, 200) } }
    results.push(result)
    store('FILED', results.slice(-60)) // written at once, so a stopped run never stores a file twice
  }
  ;(work.store || []).forEach((f) => {
    if (results.some((r) => r.id === f.id && r.drive_id)) return
    run('store', f, () => {
      const answer = UrlFetchApp.fetch(f.url, { muteHttpExceptions: true })
      if (answer.getResponseCode() !== 200) throw new Error('The file could not be read (' + answer.getResponseCode() + ').')
      const file = reviewFolder(f.folder).createFile(answer.getBlob().setContentType(f.mime).setName(f.name + '.' + f.path.split('.').pop()))
      return { drive_id: file.getId() }
    })
  })
  ;(work.share || []).forEach((f) => run('share', f, () => {
    const file = DriveApp.getFileById(f.drive_id)
    if (f.shared) file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW)
    else file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.EDIT)
    return { shared: f.shared }
  }))
  ;(work.trash || []).forEach((f) => run('trash', f, () => { DriveApp.getFileById(f.drive_id).setTrashed(true); return {} }))
}
const reviewRow = (r) => [r.code, time(r.created_at), r.product_title, r.name, r.place, r.email, r.rating, r.body, r.media.map((m) => (m.drive_id ? 'https://drive.google.com/file/d/' + m.drive_id + '/view' : m.error ? 'Problem: ' + m.error : 'On its way')).join('\n'), r.verified ? 'Yes' : 'No', r.status, r.reply, '', r.id, undefined]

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
    const quota = mailQuota()
    if (quota !== null) edits.push.mail_quota = quota
    const waiting = stored('MAILED') // results from a run that could not report them
    if (waiting.length) edits.push.mailed = waiting
    const filed = stored('FILED')
    if (filed.length) edits.push.filed = filed
    const held = edits.held // rows with a problem stay as you typed them
    let data
    let again
    do {
      data = request(props.getProperty('KEY'), props.getProperty('CURSOR'), edits.push)
      if (edits.push.mailed) props.deleteProperty('MAILED')
      if (edits.push.filed && data.reviews) props.deleteProperty('FILED')
      settle(edits, data.problems)
      data.problems.forEach((p) => { held[p.id] = 1 })
      edits = { push: {}, rows: [] }
      const free = (list) => list.filter((x) => !held[x.id])
      apply(Object.assign(data, { ads: free(data.ads), followups: free(data.followups), direct: free(data.orders.filter((o) => o.channel === 'direct')) }))
      // A deleted review is always cleared, even from a row with a problem.
      if (data.reviews) upsert(TABS.reviews, data.reviews.reviews.filter((r) => !held[r.id] || r.status === 'Deleted').map(reviewRow))
      SpreadsheetApp.flush()
      props.setProperty('CURSOR', data.cursor) // only after the rows are written
      again = false
      if ((data.mail || []).length) { deliver(data.mail); edits.push.mailed = stored('MAILED'); again = true }
      const files = data.reviews || {}
      if ([files.store, files.share, files.trash].some((l) => (l || []).length)) {
        fileReviews(files)
        edits.push.filed = stored('FILED')
        if (edits.push.filed.some((r) => !r.error)) again = true // when every one failed, try again in 5 minutes
      }
      if ((data.check || []).length) { edits.push.checked = checkLinks(data.check); again = true }
    } while ((data.more || again) && Date.now() - started < 200000)
    fillReport(data.report)
    if (received && !data.more) prune()
    writeStatus('Working. Last updated ' + Utilities.formatDate(new Date(), ZONE, 'd MMM yyyy, h:mm a') + (quota === null ? '. Emails are not being sent yet: choose Tarana Talks > Send me a test email, and allow it.' : ''))
  } finally {
    lock.releaseLock()
  }
}

function request(key, since, push) {
  const body = { push: Object.assign({ version: VERSION }, push), sheet_url: SpreadsheetApp.getActiveSpreadsheet().getUrl() }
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
  const push = { ads: [], direct: [], followups: [], reviews: [] }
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
        item = { date: day(get('Date')), campaign: plain(get('Campaign Name')), ad_set: plain(get('Ad Set')), ad_name: plain(get('Advertisement Name')), product: plain(get('Product Promoted')), amount: number(get('Amount Spent (Excluding GST)')), notes: plain(get('Notes')), impressions: number(get('Impressions')), reach: number(get('Reach')), link_clicks: number(get('Link Clicks')), landing_views: number(get('Landing Page Views')), checkouts: number(get('Initiate Checkout')), purchases: number(get('Purchases')), purchase_value: number(get('Reported Purchase Value')), deleted: /^yes$/i.test(plain(get('Remove (type YES)'))) }
        item.total = number(get('Total Ad Spend (Including GST)'))
        // Whichever amount you changed is the one that counts. The website works out the other.
        const was = (title) => before && before[typed.indexOf(at(tab, title))]
        const changed = (title) => !before || was(title) !== plain(get(title))
        if (before && !changed('Total Ad Spend (Including GST)')) { if (changed('Amount Spent (Excluding GST)')) item.total = null; else item.money = 'same' }
        if (!item.date || (item.amount === null && item.total === null)) { seen[id] = 1; return say('Add a date, and the amount with or without GST.') }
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
      } else if (kind === 'reviews') {
        if (!id || !before) return say('Reviews come from the website. They cannot be added here.')
        item = { status: plain(get('Status')), reply: String(get('Reply') || '').trim().replace(/^'/, '') }
        seen[id] = 1
        if (!REVIEW_STATUS.slice(0, 3).includes(item.status)) return say('Choose Pending, Approved or Hidden. To delete a review for good, use Reviews in the dashboard.')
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
/** Razorpay's standard charge: 2.5%, plus 18% GST on that. */
const paise = (n) => Math.round(n * 100 + 1e-7) / 100
const chargeOn = (amount) => { const c = paise(Number(amount) * 0.025); return paise(c + paise(c * 0.18)) }
const language = (o) => ({ en: 'English', hi: 'Hindi' }[o.language] || '')
const recordStatus = (o) => (o.archived ? 'Archived' : 'Active')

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
      time(p ? p.attempted_at : o.created_at), settled ? time((p && p.captured_at) || o.paid_at) : '', !refunded ? 'None' : refunded >= Number(o.amount_paid) ? 'Refunded' : 'Partially Refunded', refunded, o.reference || o.razorpay_order_id, [p && p.error, settled && o.refund_ids && 'Refund ' + o.refund_ids, o.notes].filter(Boolean).join('. '), Number((p && p.fee) || 0),
      recordStatus(o), time(o.archived_at), o.archived_by, o.archive_reason, time(o.restored_at), o.restored_by, settled && o.channel === 'razorpay' && !o.charge_free ? chargeOn(o.amount_paid) : 0, language(o)]
  })
}

function checkoutRow(o) {
  const f = o.followup && o.followup.status
  return [o.lead, o.customer_name, o.customer_email, o.customer_phone, o.product_title, Number(o.amount), time(o.clicked_at), time(o.created_at), o.razorpay_order_id ? 'Yes' : 'No', time(o.opened_at), time(o.attempted_at), time(o.paid_at), o.status === 'abandoned' ? time(o.abandoned_at) : '', time(o.failed_at), time(o.last_activity), f === 'Required' ? 'Yes' : 'No', f || 'Not Required', o.code, recordStatus(o)]
}

const deliveryRow = (d) => [d.code, d.order_code, d.lead, d.name, d.email, d.product_id, d.product_title, TYPE_NAMES[d.product_type], d.links.length ? d.links[0].url : '', d.mail_status, time(d.sent_at), Math.max(0, d.attempts - 1), d.error, time(d.last_attempt), language(d)]
const enrolmentRow = (e) => [e.code, e.student_id, e.lead, e.name, e.email, e.phone, e.batch_id, e.class_title, e.batch_title, e.instructor_name, e.reference, e.payment, Number(e.amount), ORDER_STATUS[e.payment_status], e.status, time(e.created_at), e.mail_status, time(e.sent_at), e.order_code, e.error]

function apply(data) {
  upsert(TABS.deliveries, (data.deliveries || []).map(deliveryRow))
  upsert(TABS.enrolments, (data.enrolments || []).map(enrolmentRow))
  upsert(TABS.leads, data.leads.map(leadRow))
  upsert(TABS.transactions, [].concat(...data.orders.map(transactionRows)))
  upsert(TABS.checkouts, data.orders.filter((o) => o.channel === 'razorpay').map(checkoutRow))
  // undefined leaves a cell as it is. Removed entries stay, marked, so nothing disappears from this record.
  upsert(TABS.ads, data.ads.map((a) => [dateOnly(a.spend_date), a.campaign, a.ad_set, a.ad_name, a.product_title, Number(a.amount), a.impressions, a.reach, a.link_clicks, a.landing_views, a.checkouts, a.purchases, a.purchase_value, a.deleted ? 'YES' : '', '', a.id, undefined,
    a.notes, Number(a.gst_rate) / 100, Number(a.gst_amount), Number(a.total), a.product_id, time(a.created_at), time(a.updated_at), a.deleted ? 'Removed' : 'Active']))
  upsert(TABS.direct, data.direct.map((o) => [o.customer_name, o.customer_phone, o.customer_email, o.product_title + (language(o) && o.product_type === 'ebooks' && !/\((English|Hindi)\)$/.test(o.product_title) ? ' (' + language(o) + ')' : ''), Number(o.amount), o.reference, dateOnly(Utilities.formatDate(new Date(o.paid_at || o.created_at), ZONE, 'yyyy-MM-dd')), undefined, paid(o) ? 'Verified' : o.status === 'rejected' ? 'Rejected' : DIRECT_STATUS[0], o.notes, o.code, '', o.id, undefined, recordStatus(o)]))
  upsert(TABS.followups, data.followups.map((f) => [f.name, f.phone, f.email, f.product_title, time(f.activity), f.reason, f.priority, f.status, time(f.last_contacted), dateOnly(f.next_date), f.notes, '', f.id, undefined, f.archived ? 'Archived' : 'Active']))
}

/** Updates rows by their ID wherever they are, so sorting a tab is fine. Adds the new ones below. */
function upsert(tab, incoming) {
  if (!incoming.length) return
  if (received) incoming.forEach((r) => { (received[tab.name] = received[tab.name] || {})[r[tab.key]] = 1 })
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
    while (next.length < width) next.push('')
    if (tab.manual) next[at(tab, 'Synced')] = JSON.stringify(typed.map((c) => plain(next[c])))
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
}

/** Sales that came from Meta ads when any ad visit or sale was recorded, otherwise all sales, and it says which. */
function roasOf(x) {
  if (!(x.ad_spend > 0)) return ['', '']
  const known = x.ad_events > 0 || x.ad_purchases > 0
  return [(known ? x.ad_revenue : x.gross) / x.ad_spend, known ? 'From ad sales' : 'Blended, all sales']
}

function fillReport(r) {
  upsert(TABS.products, r.products.map((p) => [p.title, TYPE_NAMES[p.type], p.views, p.clicks, p.checkouts, p.purchases, p.failed, p.abandoned, Number(p.gross), p.visitors ? p.buyers / p.visitors : '', Number(p.refunds), p.gross - p.refunds, p.id,
    Number(p.ad_base), Number(p.ad_gst), Number(p.ad_spend), Number(p.ad_revenue), roasOf(p)[0], roasOf(p)[1], r.charge_on ? Number(p.charge) : 0, p.gross - p.refunds - p.ad_spend - (r.charge_on ? p.charge : 0)]))
  const charge = r.charge_on ? Number(r.charge) : 0
  const roas = roasOf(r)
  const net = r.gross - r.refunds
  const share = (a, b) => (b > 0 ? a / b : 'No data yet')
  const list = [
    ['Total leads', r.leads, 'count'], ['Total customers', r.customers, 'count'], ['Successful purchases', r.purchases, 'count'], ['Failed payments', r.failed, 'count'], ['Abandoned checkouts', r.abandoned, 'count'],
    ['Direct payments waiting for you to verify', r.to_verify, 'count'], ['Follow-ups waiting', r.followups, 'count'],
    ['Gross revenue', Number(r.gross), 'money'], ['Refunds', Number(r.refunds), 'money'], ['Net revenue', net, 'money'], ['Meta ad spend, excluding GST', Number(r.ad_base), 'money'], ['GST on ad spend', Number(r.ad_gst), 'money'], ['Total ad spend, including GST', Number(r.ad_spend), 'money'], ['Razorpay charges, 2.5% + GST' + (r.charge_on ? '' : ' (switched off)'), charge, 'money'], ['Net after ad spend and charges (not profit)', net - r.ad_spend - charge, 'money'],
    ['Revenue from Meta ads', Number(r.ad_revenue), 'money'], ['Overall ROAS' + (roas[1] ? ' (' + roas[1].toLowerCase() + ')' : ''), roas[0] === '' ? 'No data yet' : roas[0], 'ratio'], ['Cost per purchase from ads', share(r.ad_spend, r.ad_purchases), 'money'],
    ['Checkout conversion (paid ÷ opened)', share(r.checkouts_paid, r.checkouts), 'percent'], ['Leads who bought', share(r.leads_bought, r.leads), 'percent'], ['Abandoned checkout rate', share(r.checkouts_left, r.checkouts_settled), 'percent'],
  ]
  const range = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Summary').getRange(5, 1, list.length, 2)
  range.setValues(list.map((l) => [l[0], l[1]]))
  range.setNumberFormats(list.map((l) => ['@', FORMATS[l[2]]]))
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
    s.getRange(26, 1, 3, 1).setValues([['Type only in Meta Ad Spending, Direct Payments, Follow-ups and Reviews. The other tabs are filled in for you.'], ['This spreadsheet holds customer details. Share it only with people who need them.'], ['For figures by date, open CRM & Analytics in your website dashboard.']])
    s.setColumnWidth(1, 430).setColumnWidth(2, 170).setHiddenGridlines(true)
    s.getRange(5, 2, 20, 1).setHorizontalAlignment('right')
    s.protect().setDescription('Filled in automatically').setWarningOnly(true)
    made = true
  }
  Object.keys(TABS).forEach((kind) => {
    const tab = TABS[kind]
    const present = book.getSheetByName(tab.name)
    if (present) { if (extend(present, tab)) made = true; return }
    const sheet = book.insertSheet(tab.name, book.getNumSheets())
    const width = tab.columns.length
    if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns())
    sheet.getRange(1, 1).setValue(tab.note).setFontColor('#6a6278')
    sheet.getRange(2, 1, 1, width).setValues([tab.columns.map((c) => c[0])]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#463561')
    sheet.setFrozenRows(2)
    tab.columns.forEach((c, i) => sheet.setColumnWidth(i + 1, /Name|Email|Product$|Product |Notes|Reference|Problem|Interested|^Review$|Photos|Reply/.test(c[0]) ? 200 : 140))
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

/** Adds the columns this version needs to a tab made earlier. Your own columns on the right move along. */
function extend(sheet, tab) {
  const width = tab.columns.length
  const max = sheet.getMaxColumns()
  let have = tab.had // the first version's columns, and then each later one that is already there
  while (have < width && max > have && plain(sheet.getRange(2, have + 1).getValues()[0][0]) === tab.columns[have][0]) have++
  const extra = width - have
  if (!extra) return false
  const used = max > have && sheet.getLastColumn() > have
  if (used) sheet.insertColumnsBefore(have + 1, extra)
  else if (max < width) sheet.insertColumnsAfter(max, width - max)
  const added = tab.columns.slice(have)
  sheet.getRange(2, have + 1, 1, extra).setValues([added.map((c) => c[0])]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#463561')
  sheet.getRange(1, 1).setValue(tab.note)
  added.forEach((c, i) => {
    sheet.setColumnWidth(have + i + 1, /Notes|Reason|By$/.test(c[0]) ? 200 : 150)
    if (c[2]) sheet.getRange(2, have + i + 1).setBackground('#dbad43').setFontColor('#29203a')
  })
  if (tab === TABS.ads && have === tab.had) sheet.getRange(2, 6).setValue(tab.columns[5][0])
  sheet.showColumns(have + 1, extra) // a column added beside a hidden one can arrive hidden
  decorate(sheet, tab)
  return true
}

function decorate(sheet, tab) {
  const n = sheet.getMaxRows() - FIRST + 1
  tab.columns.forEach((c, i) => sheet.getRange(FIRST, i + 1, n, 1).setNumberFormat(FORMATS[c[1] || 'text']))
  const choose = (title, list) => sheet.getRange(FIRST, at(tab, title) + 1, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).build())
  const dates = (title) => sheet.getRange(FIRST, at(tab, title) + 1, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).setHelpText('Type a date like 23/12/2026').build())
  if (tab === TABS.ads) dates('Date')
  if (tab === TABS.direct) { choose('Verification Status', DIRECT_STATUS); dates('Transaction Date') }
  if (tab === TABS.reviews) choose('Status', REVIEW_STATUS)
  if (tab === TABS.followups) { choose('Follow-up Status', FOLLOW_STATUS); choose('Priority', ['High', 'Normal', 'Low']); dates('Next Follow-up Date'); dates('Last Contacted') }
}
