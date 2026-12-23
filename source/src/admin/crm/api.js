import { client, explain } from '../../content/repositories/supabaseRepository.js'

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
  clearTest: () => rpc('crm_clear_test'),
  saveFollowup: async (id, patch) => check(await client.from('followups').update(patch).eq('id', id).select('id')),
  saveAd: async (row) => check(await client.from('ad_spend').upsert(row).select('id')),
}
