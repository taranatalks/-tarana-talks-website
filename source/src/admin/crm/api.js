import { client, explain, session } from '../../content/repositories/supabaseRepository.js'
import { supabaseUrl } from '../../content/repositories/config.js'

const check = ({ data, error }) => {
  if (error) throw new Error(explain(error))
  return data
}
const rpc = async (name, args) => check(await client.rpc(name, args))

export const crm = {
  report: ({ from, to }, test) => rpc('crm_report', { p_from: from.toISOString(), p_to: to.toISOString(), p_test: test }),
  list: (kind, test = false) => rpc('crm_list', { p_kind: kind, p_test: test }),
  setup: () => rpc('crm_setup'),
  recordDirect: (p) => rpc('crm_record_direct', { p }),
  decideDirect: (id, verified, sure = false) => rpc('crm_decide_direct', { p_order: id, p_verified: verified, p_sure: sure }),
  refundDirect: (id, amount) => rpc('crm_refund_direct', { p_order: id, p_amount: amount }),
  addEnquiry: (p) => rpc('crm_add_enquiry', { p }),
  setLive: (on) => rpc('crm_set_live', { p_on: on }),
  newSheetsKey: () => rpc('crm_new_sheets_key'),
  transactions: (archived, test, search, limit) => rpc('crm_transactions', { p_archived: archived, p_test: test, p_search: search || null, p_limit: limit }),
  latest: (n, test) => rpc('crm_latest', { p_n: n, p_test: test }),
  archive: (ids, reason) => rpc('crm_archive', { p_orders: ids, p_reason: reason }),
  setCharge: (on) => rpc('crm_set_charge', { p_on: on }),
  chargeFree: (id, free) => rpc('crm_charge_free', { p_order: id, p_free: free }),
  restore: (ids) => rpc('crm_restore', { p_orders: ids }),
  settings: async (id) => check(await client.from('fulfilment_settings').select('*').eq('id', id).maybeSingle()),
  saveSettings: async (id, v) => check(await client.from('fulfilment_settings').upsert({ id, ...v }).select().single()),
  previewEmail: (kind, id, data) => rpc('crm_email_preview', { p_kind: kind, p_id: id, p_data: data }),
  /** Why each combo cannot be sold right now, or null. */
  combos: () => rpc('crm_combos'),
  fulfilment: (id) => rpc('crm_fulfilment', { p_order: id }),
  sendEmail: (id, email, batch) => rpc('crm_send_email', { p_order: id, p_email: email, p_batch: batch || null }),
  students: (test, batch, search, limit) => rpc('crm_students', { p_test: test, p_batch: batch || null, p_search: search || null, p_limit: limit }),
  /** The paid order behind each review: { by: 'email' | 'name', paid, code, others }. */
  reviewOrders: async () => check(await client.rpc('crm_review_matches')),
  verifyReview: (id, on) => rpc('crm_review_verify', { p_id: id, p_on: on }),
  reviews: async () => check(await client.from('reviews').select('*, review_media(*)').in('status', ['Pending', 'Approved', 'Hidden']).order('created_at', { ascending: false }).order('position', { referencedTable: 'review_media' }).limit(1000)),
  /** Whether the review form asks for the month. Give true or false to change it. */
  reviewMonth: async (on = null) => check(await client.rpc('crm_review_month', { p_on: on })),
  setReview: (id, status, reply) => rpc('crm_review_set', { p_id: id, p_status: status, p_reply: reply }),
  deleteReview: (id) => rpc('crm_review_delete', { p_id: id }),
  partners: () => rpc('crm_partners'),
  savePartner: (id, status, notes) => rpc('crm_partner_save', { p_id: id, p_status: status, p_notes: notes }),
  deletePartner: (id) => rpc('crm_partner_delete', { p_id: id }),
  meta: (days) => rpc('crm_meta', { p_days: days }),
  metaEvents: (test, name, status) => rpc('crm_meta_events', { p_test: test, p_name: name || null, p_status: status || null, p_limit: 100 }),
  saveMeta: (p) => rpc('crm_meta_save', { p }),
  disconnectMeta: () => rpc('crm_meta_disconnect'),
  retryMeta: (id) => rpc('crm_meta_retry', { p_id: id || null }),
  /** Asks the server to talk to Meta. The token itself never comes to the browser. */
  testMeta: async (target) => {
    const token = await session.token()
    const res = await fetch(`${supabaseUrl}/functions/v1/shop/meta-test`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ target }) })
    const answer = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(answer.error || 'The test could not run. Try again in a moment.')
    return answer
  },
  saveFollowup: async (id, patch) => check(await client.from('followups').update(patch).eq('id', id).select('id')),
  saveAd: async (row) => check(await client.from('ad_spend').upsert(row).select('id')),
}
