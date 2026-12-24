import StringDivider from './StringDivider.jsx'
/** Hero for listing pages and simple pages. `art` is any visual for the right side. */
export default function PageHero({ title, text, children, art }) {
  return (
    <>
    <section className={`page-hero ${art ? '' : 'page-hero--plain'}`}>
      <div className="container page-hero__row">
        <div className="page-hero__copy">
          <h1>{title}</h1>
          {text && <p className="lead">{text}</p>}
          {children}
        </div>
        {art && <div className="page-hero__art" aria-hidden="true">{art}</div>}
      </div>
    </section>
    <StringDivider />
    </>
  )
}
