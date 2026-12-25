import { Link } from 'react-router-dom'
import { Check, X } from 'lucide-react'
import { CheckList, DetailList, DetailSection, PersonSection } from './parts.jsx'
import Accordion from '../../components/Accordion.jsx'
import Price from '../../components/Price.jsx'
import { asset } from '../../utils/links.js'
import { plural } from '../../utils/format.js'
import { weekDays, availability, notFor, steps } from '../../data/taxonomy.js'
import { scheduleText } from '../../content/resolve.js'
import { layouts } from '../layouts.js'

/**
 * PAGE SECTIONS
 * Each one receives { item, batch, titles } and returns nothing when it has no content.
 * To add a section: write it here, add its key to `sections`, then place the key in layouts.js.
 */
const has = (list) => Array.isArray(list) && list.length > 0
const paragraphs = (text) => text.split(/\n{2,}/).map((p) => <p key={p}>{p}</p>)

const Introduction = ({ item }) => item.introduction
  ? <DetailSection title="Introduction"><div className="copy">{paragraphs(item.introduction)}</div></DetailSection> : null

const Outcomes = ({ item }) => has(item.outcomes)
  ? <DetailSection title="What you'll learn"><CheckList items={item.outcomes} /></DetailSection> : null

const Contents = ({ item }) => has(item.contents) ? (
  <DetailSection title="What's inside">
    <ol className="contents">
      {item.contents.map((c, i) => <li key={i}><h3>{c.title}</h3><p>{c.detail}</p></li>)}
    </ol>
  </DetailSection>
) : null

const Preview = ({ item }) => has(item.previewPages) ? (
  <DetailSection title="Look inside" id="preview" text={"A few pages from the eBook."}>
    <div className="pages" tabIndex={0} role="group" aria-label="Preview pages, scroll sideways">
      {item.previewPages.map((p, i) => (
        <figure key={i}>
          <img src={asset(p.image)} alt={`Preview page${p.caption ? `: ${p.caption}` : ` ${i + 1}`}`} loading="lazy" />
          {p.caption && <figcaption>{p.caption}</figcaption>}
        </figure>
      ))}
    </div>
  </DetailSection>
) : null

const Curriculum = ({ item }) => {
  if (!has(item.curriculum)) return null
  const lessons = item.curriculum.reduce((n, m) => n + (m.lessons?.length || 0), 0)
  return (
    <DetailSection title="Curriculum" text={[plural(item.curriculum.length, 'module'), lessons && plural(lessons, 'lesson')].filter(Boolean).join(', ')}>
      <Accordion items={item.curriculum.map((m, i) => ({
        title: m.title || `Module ${i + 1}`,
        aside: has(m.lessons) ? plural(m.lessons.length, 'lesson') : '',
        content: <ul className="lessons">{(m.lessons || []).map((l, n) => <li key={n}>{l}</li>)}</ul>,
      }))} />
    </DetailSection>
  )
}

const Requirements = ({ item }) => has(item.requirements)
  ? <DetailSection title="What you need"><CheckList items={item.requirements} /></DetailSection> : null

/** Who it suits, and who it does not. Saying both saves people from buying the wrong thing. */
const Fit = ({ item }) => {
  if (!has(item.audience) && !has(item.notFor)) return null
  const no = has(item.notFor) ? item.notFor : notFor[item.type]
  return (
    <DetailSection title="Is this right for you?">
      <div className="fit">
        {has(item.audience) && <div className="fit__yes"><h3>A good fit</h3><ul>{item.audience.map((a) => <li key={a.title}><Check size={18} strokeWidth={2.5} aria-hidden="true" /><p><strong>{a.title}</strong>{a.detail}</p></li>)}</ul></div>}
        <div className="fit__no"><h3>Choose something else if you want</h3><ul>{no.map((t) => <li key={t}><X size={18} strokeWidth={2.5} aria-hidden="true" /><p>{t}</p></li>)}</ul></div>
      </div>
    </DetailSection>
  )
}

/** What happens after the button. Left out when there is nothing to pay for yet. */
const Steps = ({ item, batch }) => {
  if (item.type === 'liveClasses' ? !batch || ['full', 'waitlist'].includes(batch.availability) : item.price == null) return null
  return (
    <DetailSection title="How it works">
      <ol className="steps">{steps[item.type].map((s) => <li key={s.title}><h3>{s.title}</h3><p>{s.detail}</p></li>)}</ol>
    </DetailSection>
  )
}

const Benefits = ({ item }) => has(item.benefits)
  ? <DetailSection title="Why this course works"><DetailList items={item.benefits} /></DetailSection> : null

const Author = ({ item }) => <PersonSection title="About the author" person={item.person} />
const Instructor = ({ item, batch }) => <PersonSection title="Your instructor" person={batch?.person || item.person} />

/** Shown only when there is a choice to make. Each batch has its own address. */
const Batches = ({ item, batch }) => item.batches?.length > 1 ? (
  <DetailSection title="Choose a batch" id="batches">
    <ul className="batches">
      {item.batches.map((b) => (
        <li key={b.id}>
          <Link to={`/live-classes/${item.slug}/${b.slug}`} preventScrollReset aria-current={b.id === batch?.id ? 'true' : undefined}>
            <span><strong>{b.title}</strong><span>{scheduleText(b)}</span></span>
            <span><Price item={b} /><span className={`status status--${b.availability}`}>{availability[b.availability]}</span></span>
          </Link>
        </li>
      ))}
    </ul>
  </DetailSection>
) : null

const Structure = ({ item }) => {
  if (!has(item.structure)) return null
  const total = item.structure.reduce((n, s) => n + (Number(s.minutes) || 0), 0)
  return (
    <DetailSection title="How a class runs" text={total ? `${total} minutes, from ${item.structure[0].title.toLowerCase()} to ${item.structure.at(-1).title.toLowerCase()}.` : null}>
      <ol className="timeline">
        {item.structure.map((s, i) => (
          <li key={i} style={{ '--minutes': s.minutes || 10 }}>
            {s.minutes && <span className="timeline__time">{s.minutes} min</span>}
            <h3>{s.title}</h3>
            <p>{s.detail}</p>
          </li>
        ))}
      </ol>
    </DetailSection>
  )
}

const Schedule = ({ batch }) => has(batch?.days) ? (
  <DetailSection title="Schedule" text={`All times in ${batch.zone}.`}>
    <ol className="week">
      {weekDays.map((day) => {
        const on = batch.days.includes(day)
        return (
          <li key={day} className={on ? 'has-class' : ''}>
            <strong>{day}</strong>
            {on ? <span>{batch.startLabel} {batch.endTime && <><br />to {batch.endTime}</>}</span> : <span className="visually-hidden">No class</span>}
          </li>
        )
      })}
    </ol>
  </DetailSection>
) : null

const BatchInfo = ({ item, batch }) => {
  if (!batch) return null
  const rows = [
    { label: 'Next batch', value: batch.startDate ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(batch.startDate)) : 'Date to be announced' },
    { label: 'Availability', value: availability[batch.availability] },
    batch.capacity && { label: 'Batch size', value: `Up to ${plural(batch.capacity, 'learner')}` },
    batch.packageDetails && { label: 'Package', value: batch.packageDetails },
    ...(batch.facts || []),
    ...(item.facts || []),
  ].filter(Boolean)
  return (
    <DetailSection title="Batch information">
      <dl className="facts facts--inline">{rows.map((b, i) => <div key={i}><dt>{b.label}</dt><dd>{b.value}</dd></div>)}</dl>
    </DetailSection>
  )
}

export const sections = {
  introduction: Introduction, outcomes: Outcomes, contents: Contents, preview: Preview, curriculum: Curriculum,
  requirements: Requirements, fit: Fit, steps: Steps, benefits: Benefits, author: Author, instructor: Instructor,
  batches: Batches, structure: Structure, schedule: Schedule, batchInfo: BatchInfo,
}

export default function Sections({ item, batch }) {
  return layouts[item.type].map((key) => {
    const Section = sections[key]
    return <Section key={key} item={item} batch={batch} />
  })
}
