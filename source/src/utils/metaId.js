/** The product identifier Meta sees. private.meta_content in supabase/meta.sql follows the same rule. */
const ending = { ebooks: '-ebook', courses: '-course', liveClasses: '-live', combos: '-combo' }
export const metaId = (collection, item) => item.metaId?.trim() || item.slug + ending[collection]
