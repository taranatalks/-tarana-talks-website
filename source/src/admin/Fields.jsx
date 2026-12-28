import { useId, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import DocumentField from './DocumentField.jsx'
import SamplePdfField from './SamplePdfField.jsx'
import ImageField from './ImageField.jsx'
import RelatedField from './RelatedField.jsx'
import { ComboArt, ComboSum, ProductPicker } from './ComboFields.jsx'
import { percentOff, offerRound, priceNow } from '../content/resolve.js'
import { formatPrice } from '../utils/format.js'
import { useAdmin } from './AdminContext.jsx'
import { newId, slugify } from '../content/model.js'
import { offerHours, withTiming } from './offerTiming.js'
import { now } from '../utils/time.js'

const option = (o) => (typeof o === 'string' ? { value: o, label: o } : o)
const move = (list, from, to) => { const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next }

function RowButtons({ index, count, name, onMove, onRemove }) {
  return (
    <span className="row-buttons">
      <button type="button" aria-label={`Move ${name} ${index + 1} up`} disabled={index === 0} onClick={() => onMove(index - 1)}><ArrowUp size={16} /></button>
      <button type="button" aria-label={`Move ${name} ${index + 1} down`} disabled={index === count - 1} onClick={() => onMove(index + 1)}><ArrowDown size={16} /></button>
      <button type="button" aria-label={`Remove ${name} ${index + 1}`} onClick={onRemove}><X size={16} /></button>
    </span>
  )
}

function ListField({ field, value = [], onChange }) {
  return (
    <fieldset className="repeat">
      <legend>{field.label}</legend>
      {field.help && <p className="field__help">{field.help}</p>}
      {value.map((text, i) => (
        <div className="repeat__line" key={i}>
          <textarea rows={1} aria-label={`${field.label}, ${field.item} ${i + 1}`} value={text}
            onChange={(e) => onChange(value.map((v, n) => (n === i ? e.target.value : v)))}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onChange([...value.slice(0, i + 1), '', ...value.slice(i + 1)]); const line = e.currentTarget.parentElement; requestAnimationFrame(() => line.nextElementSibling?.querySelector('textarea')?.focus()) } }} />
          <RowButtons index={i} count={value.length} name={field.item} onMove={(to) => onChange(move(value, i, to))} onRemove={() => onChange(value.filter((_, n) => n !== i))} />
        </div>
      ))}
      <button type="button" className="add-btn" onClick={() => onChange([...value, ''])}><Plus size={16} aria-hidden="true" />Add {field.item}</button>
    </fieldset>
  )
}

function RowsField({ field, value = [], onChange, error }) {
  return (
    <fieldset className="repeat" data-field={field.key} tabIndex={-1}>
      <legend>{field.label}</legend>
      {field.help && <p className="field__help">{field.help}</p>}
      {value.map((row, i) => (
        <div className="repeat__group" key={row._key ?? i} role="group" aria-label={`${field.item} ${i + 1}`}>
          <div className="repeat__head">
            <strong>{field.item[0].toUpperCase() + field.item.slice(1)} {i + 1}</strong>
            <RowButtons index={i} count={value.length} name={field.item} onMove={(to) => onChange(move(value, i, to))} onRemove={() => onChange(value.filter((_, n) => n !== i))} />
          </div>
          <div className="fields">
            {field.fields.map((f) => <Field key={f.key} field={f} record={row} value={row[f.key]} onChange={(v) => onChange(value.map((r, n) => (n === i ? { ...r, [f.key]: v } : r)))} />)}
          </div>
        </div>
      ))}
      <button type="button" className="add-btn" onClick={() => onChange([...value, { _key: newId() }])}><Plus size={16} aria-hidden="true" />Add {field.item}</button>
      {error && <p className="field__error">{error}</p>}
    </fieldset>
  )
}

const span = (h) => (h % 24 ? `${h} hour${h === 1 ? '' : 's'}` : `${h / 24} day${h === 24 ? '' : 's'}`)
const moment = (t) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(t)

/** Says what customers see now, and what saving will do, with the values in the form. */
function OfferState({ record: r, collection, onChange }) {
  const { content } = useAdmin()
  const price = Number(r.price), offer = Number(r.offerPrice)
  const ready = (h, least) => h !== '' && h !== null && Number.isInteger(Number(h)) && Number(h) >= least
  if (!(price > 0) || r.offerPrice == null || r.offerPrice === '' || !(offer < price) || !ready(offerHours(r), 0)) return null
  const before = content[collection]?.find((x) => x.id === r.id)
  const next = withTiming({ ...r, price, offerPrice: offer }, before)
  const live = priceNow(next).offer
  const round = offerRound(next)
  const starts = next.offerStartsAt !== before?.offerStartsAt || !before?.offerOn
  const full = formatPrice(price, r.currency)
  const lead = !live ? (Date.parse(next.offerStartsAt) > now() ? 'Scheduled' : 'Ended') : starts ? 'Starts when you save' : 'Running now'
  const rest = !live ? `Customers pay ${full}${round.start > now() ? ` until ${moment(round.start)}` : ''}.`
    : !round.end ? `${formatPrice(offer, r.currency)} stays on until you switch the offer off. No countdown is shown.`
      : round.repeats ? `${formatPrice(offer, r.currency)}. The countdown reaches zero at ${moment(round.end)} and starts again at once, for ${span(Number(offerHours(next)))}.`
        : `${formatPrice(offer, r.currency)} until ${moment(round.end)}. Then ${full} again.`
  return (
    <div className={`offer-state ${live ? 'is-live' : ''}`} role="status">
      <p><strong>{lead}.</strong> {rest} The saving is {percentOff(price, offer)}%.</p>
      {!live && <button type="button" className="link-btn" onClick={() => onChange('start')}>Start it again</button>}
    </div>
  )
}

/** A number of hours: a few buttons, and Custom for any other whole number. */
function Hours({ field, record, onChange, error, base, id }) {
  const value = field.shown(record)
  const choices = [...field.presets, ...(field.last || [])]
  const known = choices.some(([h]) => h === Number(value)) && value !== ''
  const [custom, setCustom] = useState(false)
  const open = custom || !known
  return (
    <fieldset className="field hours">
      <legend className="field__label">{field.label}</legend>
      <div className="chips__row">
        {field.presets.map(([h, label]) => <button type="button" key={h} className="chip" aria-pressed={!open && Number(value) === h} onClick={() => { setCustom(false); onChange(h) }}>{label}</button>)}
        <button type="button" className="chip" aria-pressed={open} onClick={() => { setCustom(true); if (Number(value) === 0) onChange('') }}>Custom</button>
        {field.last?.map(([h, label]) => <button type="button" key={h} className="chip" aria-pressed={!open && Number(value) === h} onClick={() => { setCustom(false); onChange(h) }}>{label}</button>)}
      </div>
      {open && <label className="hours__custom"><input {...base} type="number" inputMode="numeric" min="1" max="720" step="1" value={value} aria-label={`${field.label}, in hours`} onChange={(e) => { setCustom(true); onChange(e.target.value === '' ? '' : Number(e.target.value) || '') }} /><span>hours</span></label>}
      {error && <p className="field__error" id={`${id}-e`}>{error}</p>}
      <p className="field__help" id={`${id}-h`}>{field.help}</p>
    </fieldset>
  )
}

/** Draws any field described in schemas.js. */
export default function Field({ field, record, value, onChange, error, collection }) {
  const { content } = useAdmin()
  const id = useId()
  const describedBy = [error && `${id}-e`, field.help && `${id}-h`].filter(Boolean).join(' ') || undefined
  const base = { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy, 'data-field': field.key }

  if (field.type === 'image') return <ImageField label={field.label} value={value} onChange={onChange} ratio={field.ratio} best={field.best} fit={field.fit || record.coverFit || 'cover'} person={field.person && { ...field.person, record, crop: record[`${field.key.replace(/Id$/, '')}Crop`] }} banner={field.banner && { record, kind: ['courses', 'combos'].includes(collection) ? 'courses' : 'liveClasses' }} />
  if (field.type === 'document') return <DocumentField field={field} value={value} onChange={onChange} error={error} />
  if (field.type === 'samplePdf') return <SamplePdfField field={field} value={value} onChange={onChange} error={error} />
  if (field.type === 'related') return <RelatedField {...{ id, value, onChange, error, record, collection }} />
  if (field.type === 'products') return <ProductPicker field={field} value={value || []} onChange={onChange} error={error} />
  if (field.type === 'comboArt') return <ComboArt productIds={record.productIds} />
  if (field.type === 'comboSum') return <ComboSum record={record} />
  if (field.type === 'offerState') return <OfferState {...{ record, collection, onChange }} />
  if (field.type === 'list') return <ListField field={field} value={value || []} onChange={onChange} />
  if (field.type === 'rows') return <RowsField field={field} value={value || []} onChange={onChange} error={error} />
  if (field.type === 'tags') {
    return (
      <div className="field">
        <span className="field__label">{field.label}</span>
        <div className="chips__row">{(value || []).map((t) => <button type="button" key={t} className="tag" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Remove sample label: ${t}`}>{t}<X size={14} aria-hidden="true" /></button>)}</div>
        <p className="field__help">{field.help}</p>
      </div>
    )
  }
  if (field.type === 'days' || field.type === 'checks') {
    const list = value || []
    return (
      <fieldset className="field">
        <legend className="field__label">{field.label}</legend>
        <div className="chips__row">
          {field.options.map(option).map((o) => {
            const on = list.includes(o.value)
            // Kept in the order of the options, so days always read Monday to Sunday.
            return <button type="button" key={o.value} className="chip" aria-pressed={on} onClick={() => onChange(field.options.map((x) => option(x).value).filter((v) => (v === o.value ? !on : list.includes(v))))}>{o.label}</button>
          })}
        </div>
        {field.help && <p className="field__help">{field.help}</p>}
      </fieldset>
    )
  }

  if (field.type === 'switch') {
    const on = value ?? field.blank ?? false
    return (
      <div className="field">
        <button type="button" className="switch" role="switch" aria-checked={on} aria-describedby={describedBy} data-field={field.key} onClick={() => onChange(!on)}><i aria-hidden="true" /><span>{field.label}</span></button>
        {field.help && <p className="field__help" id={`${id}-h`}>{field.help}</p>}
      </div>
    )
  }
  if (field.type === 'range') {
    const now = value ?? field.blank
    return (
      <div className="field range">
        <label className="field__label" htmlFor={id}>{field.label}<output htmlFor={id}>{field.unit ? `${now}${field.unit}` : now === 50 ? 'Centre' : now < 50 ? field.ends[0] : field.ends[1]}</output></label>
        <input {...base} type="range" min={field.min} max={field.max} step="1" value={now} onChange={(e) => onChange(Number(e.target.value))} />
        {now !== field.blank && <button type="button" className="link-btn" onClick={() => onChange(field.blank)}>Reset<span className="visually-hidden"> {field.label}</span></button>}
        {field.help && <p className="field__help" id={`${id}-h`}>{field.help}</p>}
      </div>
    )
  }
  if (field.type === 'hours') return <Hours {...{ field, record, onChange, error, base, id }} />

  const set = (e) => onChange(e.target.value)
  let control
  // Shown and typed in India time, stored as an exact moment.
  if (field.type === 'datetime') control = <input {...base} type="datetime-local" value={value ? new Date(Date.parse(value) + 19800000).toISOString().slice(0, 16) : ''} onChange={(e) => onChange(e.target.value ? new Date(`${e.target.value}:00+05:30`).toISOString() : null)} />
  if (control) { /* made above */ } else if (field.type === 'textarea') control = <textarea {...base} rows={field.rows || 3} value={value ?? ''} onChange={set} />
  else if (field.type === 'select' || field.type === 'relation') {
    const options = field.type === 'relation'
      ? content[field.to].filter((r) => field.to !== 'categories' || r.id === value || !r.appliesTo?.length || r.appliesTo.includes(collection)).sort((a, b) => a.name.localeCompare(b.name)).map((r) => ({ value: r.id, label: r.name }))
      : (typeof field.options === 'function' ? field.options() : field.options).map(option)
    control = (
      <select {...base} value={value ?? ''} onChange={set}>
        {!field.plain && <option value="">{field.empty || 'Not chosen'}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    )
  } else if (field.type === 'slug') {
    control = (
      <div className="with-button">
        <input {...base} type="text" value={value ?? ''} onChange={set} onBlur={(e) => onChange(slugify(e.target.value))} autoCapitalize="none" spellCheck="false" />
        <button type="button" className="link-btn" onClick={() => onChange(slugify(record[field.from]))}>Use {field.from}</button>
      </div>
    )
  } else {
    const type = { money: 'number', number: 'number', url: 'url', youtube: 'url', date: 'date', time: 'time' }[field.type] || 'text'
    control = <input {...base} type={type} value={value ?? ''} onChange={set} placeholder={field.placeholder || (type === 'url' ? 'https://' : undefined)}
      min={type === 'number' ? field.min ?? 0 : undefined} step={field.type === 'money' ? '0.01' : undefined} inputMode={type === 'number' ? 'decimal' : undefined} />
  }
  return (
    <div className={`field ${field.width === 'half' ? 'field--half' : ''}`}>
      <label className="field__label" htmlFor={id}>{field.label}{field.required && <span className="field__required"> (required)</span>}{field.max && <span className={`field__count ${(value || '').length > field.max ? 'is-over' : ''}`}>{(value || '').length}/{field.max}</span>}</label>
      {control}
      {error && <p className="field__error" id={`${id}-e`}>{error}</p>}
      {field.help && <p className="field__help" id={`${id}-h`}>{field.help}</p>}
    </div>
  )
}
