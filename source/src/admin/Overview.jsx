import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import Button from '../components/Button.jsx'
import { PageHeader } from './ui.jsx'
import { useAdmin } from './AdminContext.jsx'
import { schemas } from './schemas.js'
import { suggestions } from './validate.js'
import { plural } from '../utils/format.js'

const types = ['ebooks', 'courses', 'liveClasses', 'combos']

export default function Overview() {
  const { content } = useAdmin()
  const todo = ['ebooks', 'courses', 'liveClasses', 'batches', 'combos'].flatMap((type) => content[type].map((r) => {
    const parent = type === 'batches' && content.liveClasses.find((c) => c.id === r.classId)
    return {
      id: r.id,
      title: parent ? `${parent.title}: ${r.title}` : r.title,
      to: parent ? `/admin/live-classes/${parent.id}/batches/${r.id}` : `/admin/${schemas[type].path}/${r.id}`,
      list: suggestions(type, r, content),
    }
  })).filter((r) => r.list.length)

  return (
    <>
      <PageHeader title="Overview" text="Everything on your website, in one place." />
      <div className="tallies">
        {types.map((type) => {
          const list = content[type]
          const live = list.filter((r) => r.status === 'published').length
          const s = schemas[type]
          return (
            <section className="panel tally" key={type}>
              <h2><Link to={`/admin/${s.path}`}>{s.label}</Link></h2>
              <p className="tally__count"><strong>{live}</strong> {s.words ? 'active' : 'published'}</p>
              <p>{s.words ? `${list.length - live} inactive` : plural(list.length - live, 'draft')}{type === 'liveClasses' && `, ${plural(content.batches.length, 'batch', 'batches')}`}</p>
              <Button to={`/admin/${s.path}/new`} variant="outline" size="sm" icon={Plus}>Add {s.one}</Button>
            </section>
          )
        })}
      </div>
      <section className="panel">
        <h2>To finish</h2>
        {todo.length ? (
          <ul className="todo">{todo.map((t) => <li key={t.id}><Link to={t.to}>{t.title}</Link><span>{t.list.join('. ')}.</span></li>)}</ul>
        ) : <p>Every item has a cover, price and confirmed details.</p>}
      </section>
    </>
  )
}
