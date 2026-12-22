export default function SectionHeading({ title, text, as: Tag = 'h2', action, id }) {
  return (
    <div className="section-heading">
      <div>
        <Tag id={id}>{title}</Tag>
        {text && <p>{text}</p>}
      </div>
      {action}
    </div>
  )
}
