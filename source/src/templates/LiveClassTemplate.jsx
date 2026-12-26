import DetailLayout from './DetailLayout.jsx'
import Sections from './sections/index.jsx'
import RelatedItems from './RelatedItems.jsx'
import Banner from '../components/Banner.jsx'
import VideoPlayer from '../components/VideoPlayer.jsx'
import { youtubeId } from '../utils/youtube.js'
import { classLabel } from '../components/LiveClassCard.jsx'
import { scheduleText, findBySlug } from '../content/resolve.js'

/**
 * Master template for every live class and batch. Section order is in layouts.js.
 * A class describes what is taught. Its batches carry the times, prices and enrolment links.
 */
export default function LiveClassTemplate({ item, batchSlug }) {
  const batch = findBySlug(item.batches, batchSlug) || item.batches.find((b) => b.availability !== 'full') || item.batches[0]
  const several = item.batches.length > 1
  const person = batch?.person || item.person
  // What the visitor pays for: the chosen batch, named so an enquiry is clear.
  const offer = batch ? { ...batch, title: several ? `${item.title}, ${batch.title}` : item.title } : { ...item, price: null, offer: null, paymentUrl: '' }
  const intro = youtubeId(batch?.introVideoUrl)
  return (
    <DetailLayout
      item={item}
      offer={offer}
      parent={{ to: '/live-classes', label: 'Live Classes' }}
      tags={[classLabel(item), item.category, several && batch.title]}
      byline={person && `with ${person.name}`}
      media={
        <div className="frame">
          <Banner item={batch?.image ? batch : item} kind="liveClasses" alt={item.title} ratio={4 / 3}
            video={intro && ((image) => <VideoPlayer id={intro} title={`Introduction to ${offer.title}`} label="Meet this batch" note="A short introduction">{image}</VideoPlayer>)} />
        </div>
      }
      look={intro && { label: 'Watch the intro', video: true }}
      facts={[
        item.classType && { label: 'Class type', value: item.classType },
        { label: 'Schedule', value: scheduleText(batch) },
        batch?.duration && { label: 'Length', value: `${batch.duration} minutes` },
        (batch?.level || item.level) && { label: 'Level', value: batch?.level || item.level },
      ].filter(Boolean)}
      buy={{ label: !batch || batch.availability === 'full' ? 'Ask about places' : batch.availability === 'waitlist' ? 'Join waiting list' : 'Join Class', enquire: !batch || ['full', 'waitlist'].includes(batch.availability), title: 'Class pricing', includes: item.includes, promise: 'Your Student ID and joining details come to your email.' }}
      related={<RelatedItems item={item} />}
    >
      <Sections item={item} batch={batch} />
    </DetailLayout>
  )
}
