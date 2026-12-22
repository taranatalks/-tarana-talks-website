import PageHero from '../components/PageHero.jsx'
import Button from '../components/Button.jsx'

export default function NotFoundPage() {
  return (
    <PageHero title="We can't find that page" text="The link may be old, or the page may have moved. Try one of these instead.">
      <div className="btn-row">
        <Button to="/">Go to the homepage</Button>
        <Button to="/courses" variant="outline">Browse courses</Button>
      </div>
    </PageHero>
  )
}
