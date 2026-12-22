export default function TestimonialCard({ quote, name, detail }) {
  return (
    <figure className="testimonial">
      <blockquote>{quote}</blockquote>
      <figcaption><strong>{name}</strong>{detail && <span>{detail}</span>}</figcaption>
    </figure>
  )
}
