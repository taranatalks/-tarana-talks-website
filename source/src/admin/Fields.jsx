import { useId, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import DocumentField from './DocumentField.jsx'
import ImageField from './ImageField.jsx'
import { percentOff, offerRound, priceNow } from '../content/resolve.js'
import { formatPrice } from '../utils/format.js'
import { useAdmin } from './AdminContext.jsx'
import { newId, slugify } from '../content/model.js'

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

function RowsField({ field, value = [], onChange }) {
  return (
    <fieldset className="repeat">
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
    </fieldset>
  )
}

/** Says in one line what customers see with the values in the form. */
function OfferState({ record: r }) {
  const price = Number(r.price), offer = Number(r.offerPrice)
  if (!(price > 0) || r.offerPrice == null || r.offerPrice === '' || !(offer < price)) return null
  const live = priceNow({ ...r, price, offerPrice: offer }).offer
  const round = offerRound(r)
  const day = (t) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(t)
  const state = round.repeats && live ? `Running now, this round ends ${day(round.end)}` : round.repeats && Date.parse(r.offerStartsAt) < Date.now() ? `On a break. Customers see the original price until the next round starts, ${day(round.start)}` : live ? 'Running now' : r.offerEndsAt && Date.parse(r.offerEndsAt) <= Date.now() ? 'Ended. Customers see the original price' : 'Scheduled. Customers see the original price until it starts'
  return <p className={`offer-state ${live ? 'is-live' : ''}`} role="status"><strong>{state}.</strong> {formatPrice(price, r.currency)} becomes {formatPrice(offer, r.currency)}, a saving of {percentOff(price, offer)}%.</p>
}

/** One moment, typed as an India-time date and time and stored exactly, so every visitor shares it. */
function DateTime({ field, value, onChange, error, base, id }) {
  const local = value ? new Date(Date.parse(value) + 5.5 * 36e5).toISOString() : ''
  const [day, setDay] = useState(local.slice(0, 10))
  const [time, setTime] = useState(local.slice(11, 16))
  const put = (d, t) => { setDay(d); setTime(t); onChange(d ? new Date(`${d}T${t || (field.starts ? '00:00' : '23:59')}:00+05:30`).toISOString() : null) }
  return (
    <fieldset className="field when">
      <legend className="field__label">{field.label}</legend>
      <div className="when__row">
        <label><span>Date</span><input {...base} type="date" value={day} onChange={(e) => put(e.target.value, time)} /></label>
        <label><span>Time</span><input type="time" value={time} onChange={(e) => put(day, e.target.value)} /></label>
        {day && <button type="button" className="link-btn" onClick={() => put('', '')}>Clear</button>}
      </div>
      {error && <p className="field__error" id={`${id}-e`}>{error}</p>}
      {day && !time && <p className="field__help">{field.starts ? 'Without a time, the offer starts at midnight.' : 'Without a time, the offer ends at 11:59 pm.'}</p>}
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

  if (field.type === 'image') return <ImageField label={field.label} value={value} onChange={onChange} ratio={field.ratio} best={field.best} fit={field.fit || record.coverFit || 'cover'} />
  if (field.type === 'document') return <DocumentField field={field} value={value} onChange={onChange} error={error} />
  if (field.type === 'offerState') return <OfferState record={record} />
  if (field.type === 'list') return <ListField field={field} value={value || []} onChange={onChange} />
  if (field.type === 'rows') return <RowsField field={field} value={value || []} onChange={onChange} />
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
  if (field.type === 'datetime') return <DateTime {...{ field, value, onChange, error, base, id }} />

  const set = (e) => onChange(e.target.value)
  let control
  if (field.type === 'textarea') control = <textarea {...base} rows={field.rows || 3} value={value ?? ''} onChange={set} />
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
    const type = { money: 'number', number: 'number', url: 'url', date: 'date', time: 'time' }[field.type] || 'text'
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
