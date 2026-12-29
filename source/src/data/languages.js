/** The languages an eBook can be sold in. `label` is what customers see, `name` is used in sentences and records. */
export const languages = { en: { name: 'English', label: 'English' }, hi: { name: 'Hindi', label: 'हिन्दी' } }
export const languageName = (code) => languages[code]?.name || ''
/** True when the customer has to choose before paying. */
export const mustChoose = (item) => item.languages?.length > 1
