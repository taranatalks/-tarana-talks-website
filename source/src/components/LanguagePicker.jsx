import { useId } from 'react'
import { Check, FileText } from 'lucide-react'
import { languages } from '../data/languages.js'

/**
 * The language of an eBook, chosen beside its price. One language is simply named, two are a choice.
 * Real radio buttons, so it works with the keyboard and screen readers too.
 */
export default function LanguagePicker({ item, value, onChange, missing, note }) {
  const name = useId()
  const list = item.languages || []
  if (!list.length) return null
  const previews = list.filter((l) => l.preview && (!value || l.code === value))
  return (
    <div className="language">
      {list.length === 1 ? (
        <p className="language__only"><span>Language</span><strong lang={list[0].code}>{languages[list[0].code].label}</strong></p>
      ) : (
        <fieldset className={`language__set ${missing ? 'is-missing' : ''}`} aria-describedby={missing ? `${name}-m` : undefined}>
          <legend>Choose your language</legend>
          <div className="language__options">
            {list.map((l) => (
              <label key={l.code} className={value === l.code ? 'is-on' : ''}>
                <input type="radio" name={name} value={l.code} checked={value === l.code} onChange={() => onChange(l.code)} aria-label={languages[l.code].name} />
                {value === l.code && <Check size={17} strokeWidth={3} aria-hidden="true" />}<span lang={l.code}>{languages[l.code].label}</span>
              </label>
            ))}
          </div>
          {missing && <p className="language__missing" id={`${name}-m`} role="alert">Please choose English or हिन्दी first.</p>}
          {note && <p className="language__note">{note}</p>}
        </fieldset>
      )}
      {previews.map((l) => <a key={l.code} className="text-link language__preview" href={l.preview} target="_blank" rel="noopener noreferrer"><FileText size={16} aria-hidden="true" />{languages[l.code].name} preview (PDF)</a>)}
    </div>
  )
}
