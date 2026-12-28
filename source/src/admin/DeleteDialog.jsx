import { ConfirmDialog } from './ui.jsx'
import { useAdmin } from './AdminContext.jsx'
import { nameOf, schemas } from './schemas.js'
import { usage } from '../content/model.js'
import { plural } from '../utils/format.js'

/** Explains exactly what a deletion affects, and refuses when other items depend on it. */
export default function DeleteDialog({ collection, record, onClose, onDeleted }) {
  const { content, remove } = useAdmin()
  const name = nameOf(collection, record)
  const used = usage(content, collection, record.id)
  const active = collection === 'combos' && record.status === 'published'
  const inCombo = ['ebooks', 'courses'].includes(collection) && used.length > 0
  const blocked = active || inCombo || (['categories', 'instructors'].includes(collection) && used.length > 0)
  return (
    <ConfirmDialog title={active ? `${name} is active` : blocked ? `${name} is still in use` : `Delete ${name}?`} confirm={`Delete ${schemas[collection].one}`} blocked={blocked} onClose={onClose}
      onConfirm={async () => { await remove(collection, record); onClose(); onDeleted?.() }}>
      {active ? <p>Deactivate it first, so nobody is buying it while you delete it. People who already bought it keep their access.</p> : blocked ? (
        <>
          <p>{inCombo ? 'Take it out of these combo offers first:' : <>Choose a different {schemas[collection].one} for these items first:</>}</p>
          <ul className="plain-list">{used.slice(0, 8).map((u) => <li key={u.id}>{u.title}</li>)}{used.length > 8 && <li>and {used.length - 8} more</li>}</ul>
        </>
      ) : (
        <>
          <p>This cannot be undone.{schemas[collection].publishable && record.status === 'published' && ' It will also disappear from the website.'}</p>
          {collection === 'liveClasses' && used.length > 0 && <p><strong>{plural(used.length, 'batch', 'batches')} will be deleted with it:</strong> {used.map((u) => u.title).join(', ')}.</p>}
          {schemas[collection].publishable && record.status === 'published' && <p>To hide it and keep the information, cancel and unpublish it instead.</p>}
          {collection === 'combos' && <p>People who already bought it keep their access, and its sales stay in your CRM.</p>}
          {collection !== 'categories' && <p>Its images stay in your image library.</p>}
        </>
      )}
    </ConfirmDialog>
  )
}
