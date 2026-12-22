import { useId, useState } from 'react'
import { Plus } from 'lucide-react'

/** items: [{ title, aside?, content }]. Used for FAQs and course curricula. */
export default function Accordion({ items, defaultOpen = 0, headingLevel: H = 'h3' }) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <div className="accordion">
      {items.map((item, i) => {
        const isOpen = open === i
        return (
          <div className={`accordion__item ${isOpen ? 'is-open' : ''}`} key={item.title}>
            <H>
              <button type="button" aria-expanded={isOpen} aria-controls={`${id}-${i}`} id={`${id}-b${i}`}
                onClick={() => setOpen(isOpen ? -1 : i)}>
                <span>{item.title}</span>
                {item.aside && <small>{item.aside}</small>}
                <Plus size={20} aria-hidden="true" />
              </button>
            </H>
            <div className="accordion__panel" id={`${id}-${i}`} role="region" aria-labelledby={`${id}-b${i}`} inert={!isOpen}>
              <div>{item.content}</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export const FaqAccordion = ({ faqs }) => (
  <Accordion items={faqs.map((f) => ({ title: f.q, content: <p>{f.a}</p> }))} />
)
