/**
 * DASHBOARD FORMS
 * Each collection lists its field groups. The editor, validation and saving all read
 * this file, so adding a field to a form means adding one line here, and showing it
 * on the public page means using it in templates/sections.
 *
 * Field types: text, textarea, number, money, url, youtube, slug, date, time, select, relation,
 * days, checks, switch, range (a slider), hours (buttons and a number), document (a PDF), image, list (lines of text), rows (repeating groups of `fields`),
 * tags (removable labels).
 * An image with `person` opens the photo editor. `allowed`: the shapes for that place, the usual one first. `now`: how the website shows a photo without settings.
 * `width: 'half'` puts two fields side by side. `side: true` groups sit beside the form.
 */
import { mode } from '../content/repositories/config.js'
import { previewDefault, previewTypeOf } from '../content/preview.js'
import { offerHours } from './offerTiming.js'
import { bannerDefaults } from '../utils/banner.js'
import { allLevels, availability, classTypes, currencies, levels, priceUnits, weekDays } from '../data/taxonomy.js'

const pairs = (map) => Object.entries(map).map(([value, label]) => ({ value, label: label[0].toUpperCase() + label.slice(1) }))
const zones = () => {
  const common = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney']
  const all = Intl.supportedValuesOf?.('timeZone') || []
  return [...new Set([...common, ...all])].map((z) => ({ value: z, label: z.replace(/_/g, ' ') }))
}

const is = (slug) => (r) => r.slug === slug
const titled = [
  { key: 'title', label: 'Title', type: 'text' },
  { key: 'detail', label: 'Description', type: 'textarea', rows: 2 },
]
const faqs = { key: 'faqs', label: 'Questions and answers', type: 'rows', item: 'question', fields: [{ key: 'q', label: 'Question', type: 'text' }, { key: 'a', label: 'Answer', type: 'textarea', rows: 2 }] }
const notFor = { key: 'notFor', label: 'Choose something else if you want', type: 'list', item: 'line', help: 'Honest reasons not to buy, such as: A printed book. Leave empty for the standard lines.' }
const facts = { key: 'facts', label: 'Quick facts', type: 'rows', item: 'fact', help: 'Short details shown in a row, such as Format: PDF.', fields: [{ key: 'label', label: 'Label', type: 'text', width: 'half' }, { key: 'value', label: 'Value', type: 'text', width: 'half' }] }

const basics = (titleLabel) => [
  { key: 'title', label: titleLabel, type: 'text', required: true },
  { key: 'slug', label: 'URL slug', type: 'slug', from: 'title', required: true },
  { key: 'description', label: 'Short description', type: 'textarea', rows: 2, max: 160, help: 'Shown on cards and in search results.' },
  { key: 'longDescription', label: 'Full description', type: 'textarea', rows: 5, help: 'Shown at the top of the page.' },
]
const relations = (person, level) => [
  { key: 'categoryId', label: 'Instrument or category', type: 'relation', to: 'categories', width: 'half' },
  { key: 'instructorId', label: person, type: 'relation', to: 'instructors', width: 'half' },
  ...(level ? [{ key: 'level', label: 'Level', type: 'select', options: level, width: 'half' }] : []),
]
const pricing = [
  { key: 'price', label: 'Original price (MRP)', type: 'money', width: 'half', help: 'Your regular price. Use 0 for free. Leave empty to show "Price to be announced".' },
  { key: 'currency', label: 'Currency', type: 'select', options: currencies, width: 'half', plain: true },
  { key: 'paymentUrl', label: 'Payment link', type: 'url', help: 'Not needed. Your website checkout takes the payment.' },
]
/** While an offer runs, customers see and pay the offer price, and the regular price is crossed out. */
const offerOn = (r) => r.offerOn
const offer = { title: 'Offer', fields: [
  { key: 'offerOn', label: 'Enable offer', type: 'switch', help: 'Off: customers see the original price only.' },
  { key: 'offerState', type: 'offerState', when: offerOn },
  { key: 'offerPrice', label: 'Offer price', type: 'money', width: 'half', when: offerOn, help: 'What customers pay during the offer. It must be lower than the original price.' },
  { key: 'offerLabel', label: 'Offer label', type: 'text', width: 'half', when: offerOn, placeholder: 'Special offer', help: 'For example, Limited-Time Offer or Special Launch Offer.' },
  { key: 'offerHours', label: 'Offer runs for', type: 'hours', presets: [[1, '1 hour'], [2, '2 hours']], last: [[0, 'No time limit']], shown: offerHours, when: offerOn, help: 'The countdown starts when you save.' },
  { key: 'offerLoop', label: 'Loop (start again after it ends)', type: 'switch', when: (r) => r.offerOn && offerHours(r) !== 0, help: 'On: when the time is over, it starts again at once with the full time, until you switch this off. Customers see “Offer renews in”. Off: the offer runs once, and customers see “Offer ends in”.' },
  { key: 'offerTimer', label: 'Show the countdown', type: 'switch', when: (r) => r.offerOn && offerHours(r) !== 0, blank: true },
  { key: 'offerNote', label: 'Promotional description', type: 'textarea', rows: 2, when: offerOn, help: 'Optional. Shown under the price on the product page.' },
] }
const coverFit = { key: 'coverFit', label: 'How the image fits', type: 'select', plain: true, options: [{ value: 'cover', label: 'Fill the frame' }, { value: 'contain', label: 'Show the whole image' }] }
/** The banner on course and class pages. The preview above these settings is the real one. */
const hasCover = (r) => Boolean(r.coverId)
const banner = (label, best) => [
  { key: 'coverId', label, type: 'image', banner: true, best },
  { key: 'coverFit', label: 'How the image fits', type: 'select', plain: true, when: hasCover, options: [{ value: 'contain', label: 'Show the whole image (recommended)' }, { value: 'cover', label: 'Fill the frame, edges may be cut' }] },
  { key: 'coverScale', label: 'Image size', type: 'range', min: 85, max: 100, blank: bannerDefaults.coverScale, unit: '%', when: hasCover, help: 'Smaller leaves more room around the image.' },
  { key: 'coverX', label: 'Move left or right', type: 'range', min: 0, max: 100, blank: 50, ends: ['Left', 'Right'], when: hasCover },
  { key: 'coverY', label: 'Move up or down', type: 'range', min: 0, max: 100, blank: 50, ends: ['Up', 'Down'], when: hasCover, help: 'With "Fill the frame", these two choose which part stays in view.' },
]
/** One preview for each product. Which fields appear depends on the type. */
const previewKinds = { images: 'Images (sample pages)', pdf: 'PDF (first pages only)', video: 'Video (YouTube)', text: 'Text', link: 'External link' }
const previewGroup = (collection, video) => {
  const first = previewDefault[collection]
  const on = (r) => r.previewOn !== false
  const type = (...list) => (r) => on(r) && list.includes(previewTypeOf(r, collection))
  // With the database, an eBook's switch, PDF and thumbnail stand beside its languages. See LanguagePreview.
  const beside = collection === 'ebooks' && mode === 'backend' ? ['previewOn', 'previewPdf', 'previewThumbId'] : []
  return { title: beside.length ? 'Free preview (English)' : 'Free preview', fields: [
    { key: 'previewOn', label: 'Show a free preview', type: 'switch', blank: true, help: 'It appears at the top of the product page. With nothing added, nothing is shown.' },
    { key: 'previewType', label: 'Preview type', type: 'select', plain: true, when: on, help: beside.length ? 'Shown when a visitor has chosen English. The switch, the PDF and the Hindi preview are under Language & Digital Delivery Settings.' : undefined, options: [first, ...Object.keys(previewKinds).filter((k) => k !== first)].map((k) => ({ value: k, label: previewKinds[k] })) },
    { key: 'previewPages', label: 'Pages visitors can look at', type: 'rows', item: 'page', when: type('images'), fields: [{ key: 'imageId', label: 'Image', type: 'image', ratio: '3 / 4', fit: 'contain' }, { key: 'caption', label: 'Caption', type: 'text' }] },
    { key: 'previewPdf', label: 'Preview PDF', type: 'samplePdf', when: type('pdf'), help: 'A separate sample file, or the full file with a few free pages. The PDF stays on this computer. Only pictures of the free pages are uploaded, so the rest can never be opened from the website.' },
    { key: 'previewVideoUrl', label: video.label, type: 'youtube', when: type('video'), placeholder: 'https://youtu.be/...', help: `${video.help} On YouTube, set Visibility to Unlisted and keep Allow embedding on.` },
    { key: 'previewVideoTitle', label: 'Its title', type: 'text', when: type('video'), placeholder: video.title, help: 'Optional.' },
    { key: 'previewLessons', label: 'More free videos', type: 'rows', item: 'video', when: type('video'), help: 'Optional. Visitors choose between them. Add only videos that may be watched free.', fields: [{ key: 'title', label: 'Title', type: 'text' }, { key: 'url', label: 'YouTube link', type: 'youtube', placeholder: 'https://youtu.be/...' }] },
    { key: 'previewText', label: 'Sample text', type: 'textarea', rows: 9, when: type('text'), help: 'Leave an empty line between paragraphs. Paste only the part that may be read free.' },
    { key: 'previewLink', label: 'Web address of the sample', type: 'url', when: type('link'), help: 'It opens in a new tab. Check that it shows only the free sample.' },
    { key: 'previewLinkLabel', label: 'Words on the button', type: 'text', when: type('link'), placeholder: 'Open the free sample' },
    { key: 'previewNote', label: 'Preview description', type: 'textarea', rows: 2, when: on, help: 'Optional. Leave empty for the standard line.' },
    { key: 'previewThumbId', label: 'Preview thumbnail', type: 'image', ratio: '16 / 9', when: type('video', 'text', 'link'), best: '1280 x 720 px. Optional: a video uses the product cover when empty' },
  ].filter((f) => !beside.includes(f.key)) }
}
/** One product shown near the foot of the page. Chosen here, never automatically. */
const relatedGroup = { title: 'Related product', side: true, fields: [{ key: 'relatedId', type: 'related' }] }
/** Kept the same for good, so Meta sees one product even if its page address changes. */
const metaGroup = { title: 'Meta advertising', side: true, fields: [{ key: 'metaId', label: 'Product ID for Meta', type: 'text', help: 'Sent with every Meta event about this product. Do not change it once your ads run. Leave empty to use the page address.' }] }
const samples = { title: 'Hidden until you confirm', side: true, when: (r) => r.placeholders?.length > 0, fields: [{ key: 'placeholders', label: 'Example details', type: 'tags', help: 'These were written as examples, so visitors do not see them. Check each one, then remove its label here to show it on the page.' }] }

export const schemas = {
  ebooks: {
    label: 'eBooks', one: 'eBook', path: 'ebooks', publishable: true, featurable: true, ratio: '3 / 4', priced: true,
    blank: { currency: 'INR', coverStyle: 'book', coverFit: 'cover', level: 'All levels', facts: [{ label: 'Format', value: 'PDF' }] },
    groups: [
      { title: 'Basics', fields: [...basics('eBook title'), ...relations('Author', allLevels)] },
      { title: 'Price and purchase', fields: pricing },
      offer,
      previewGroup('ebooks', { label: 'YouTube link', title: 'For example, A look at this eBook', help: 'A short video about the eBook.' }),
      { title: 'About this eBook', fields: [
        { key: 'includes', label: "What's included", type: 'list', item: 'line', help: 'Shown beside the price.' },
        { key: 'outcomes', label: 'What readers will learn', type: 'list', item: 'outcome' },
        { key: 'contents', label: "What's inside", type: 'rows', item: 'chapter', fields: titled },
        { key: 'audience', label: "Who it's for", type: 'rows', item: 'audience', fields: titled },
        notFor,
        facts, faqs,
      ] },
      { title: 'Cover image', side: true, fields: [
        { key: 'coverId', label: 'Cover', type: 'image', ratio: '3 / 4', best: '1200 x 1600 px, upright' },
        { key: 'coverStyle', label: 'How the cover is shown', type: 'select', plain: true, options: [{ value: 'book', label: 'As a 3D book' }, { value: 'flat', label: 'Exactly as uploaded' }] },
        coverFit,
      ] },
      relatedGroup,
      metaGroup,
      samples,
    ],
  },
  courses: {
    label: 'Courses', one: 'course', path: 'courses', publishable: true, featurable: true, ratio: '16 / 10', priced: true,
    blank: { currency: 'INR', ...bannerDefaults, level: 'Beginner', facts: [{ label: 'Format', value: 'Pre-recorded video' }] },
    groups: [
      { title: 'Basics', fields: [...basics('Course title'), ...relations('Instructor', levels), { key: 'duration', label: 'Course duration', type: 'text', width: 'half', placeholder: 'For example, 8 hours of video' }] },
      { title: 'Price and purchase', fields: pricing },
      offer,
      previewGroup('courses', { label: 'YouTube link of the first free lecture', title: 'For example, Lesson 1: Choosing a flute', help: 'It plays at the top of the course page.' }),
      { title: 'Curriculum', fields: [{ key: 'curriculum', label: 'Modules', type: 'rows', item: 'module', fields: [{ key: 'title', label: 'Module title', type: 'text' }, { key: 'lessons', label: 'Lessons', type: 'list', item: 'lesson' }] }] },
      { title: 'About this course', fields: [
        { key: 'introduction', label: 'Course introduction', type: 'textarea', rows: 5, help: 'Optional. Leave an empty line between paragraphs.' },
        { key: 'outcomes', label: 'What learners will achieve', type: 'list', item: 'outcome' },
        { key: 'requirements', label: 'Requirements', type: 'list', item: 'requirement' },
        { key: 'audience', label: 'Who should join', type: 'rows', item: 'audience', fields: titled },
        notFor,
        { key: 'benefits', label: 'Course benefits', type: 'rows', item: 'benefit', fields: titled },
        { key: 'includes', label: "What's included", type: 'list', item: 'line', help: 'Shown beside the price.' },
        facts, faqs,
      ] },
      { title: 'Course cover', side: true, fields: banner('Banner', 'any horizontal image, 1600 px wide or more') },
      relatedGroup,
      metaGroup,
      samples,
    ],
  },
  combos: {
    label: 'Combo Offers', one: 'combo offer', path: 'combos', publishable: true, ratio: '16 / 10', addLabel: 'Create New Combo Offer', noCategory: true,
    words: { on: 'Active', off: 'Inactive', turnOn: 'Activate', turnOff: 'Deactivate', saveOff: 'Save as inactive', live: 'is saved and on sale', draft: 'is saved, but not on sale', stopped: 'is no longer on sale', started: 'is active' },
    blank: { currency: 'INR', productIds: [] },
    groups: [
      { title: 'Combo offer', fields: [
        { key: 'title', label: 'Combo offer name', type: 'text', required: true, placeholder: 'For example, The Complete Flute Learning Bundle' },
        { key: 'slug', label: 'Page address', type: 'slug', from: 'title', required: true, help: 'Made from the name. Keep it the same once you share the link or advertise it.' },
        { key: 'description', label: 'Short description', type: 'textarea', rows: 2, max: 160, help: 'Shown on the card and at the top of the page.' },
      ] },
      { title: 'Products and price', fields: [
        { key: 'comboArt', type: 'comboArt' },
        { key: 'productIds', label: 'Select products', type: 'products', help: 'Tick two or more. Any mix of eBooks and courses. Live classes are sold by themselves, because each has its own places, dates and Student ID.' },
        { key: 'price', label: 'Combo selling price', type: 'money', min: 1, required: true, width: 'half' },
        { key: 'comboSum', type: 'comboSum' },
      ] },
      { title: 'Countdown and dates', fields: [
        { key: 'loopTimer', label: 'Repeating countdown', type: 'switch', blank: true, when: (r) => !r.endsAt, help: 'On: customers see “Offer renews in”, like on your products. At zero it starts again with the full time. The price stays the same.' },
        { key: 'loopHours', label: 'Countdown runs for', type: 'hours', presets: [[1, '1 hour'], [2, '2 hours']], last: [], shown: (r) => r.loopHours ?? 1, when: (r) => !r.endsAt && r.loopTimer !== false },
        { key: 'startsAt', label: 'Offer starts', type: 'datetime', width: 'half', help: 'India time. Leave empty to start as soon as it is active.' },
        { key: 'endsAt', label: 'Offer ends', type: 'datetime', width: 'half', help: 'India time. Leave empty for no end. With an end date, the countdown runs to that date instead.' },
        { key: 'showTimer', label: 'Show a countdown to the end', type: 'switch', blank: true, when: (r) => Boolean(r.endsAt) },
      ] },
      { title: 'More about it (optional)', fields: [{ key: 'longDescription', label: 'Longer description', type: 'textarea', rows: 5, help: 'Shown on the combo page. Leave an empty line between paragraphs. Each product already brings its own description.' }] },
      relatedGroup,
      metaGroup,
    ],
  },
  liveClasses: {
    label: 'Live Classes', one: 'live class', path: 'live-classes', publishable: true, featurable: true, ratio: '4 / 3',
    blank: { ...bannerDefaults, classType: 'Group', level: 'Beginner' },
    groups: [
      { title: 'Basics', fields: [...basics('Class title'), { key: 'classType', label: 'Class type', type: 'select', options: classTypes, width: 'half' }, ...relations('Instructor', allLevels)] },
      previewGroup('liveClasses', { label: 'YouTube link of the instructor introduction or a sample class', title: 'For example, Meet Prateek', help: 'It plays at the top of the page. A batch with its own intro video shows that one instead.' }),
      { title: 'About this class', fields: [
        { key: 'outcomes', label: 'What learners will achieve', type: 'list', item: 'outcome' },
        { key: 'structure', label: 'Class structure', type: 'rows', item: 'part', fields: [{ key: 'title', label: 'Part', type: 'text', width: 'half' }, { key: 'minutes', label: 'Minutes', type: 'number', width: 'half' }, { key: 'detail', label: 'Description', type: 'text' }] },
        { key: 'requirements', label: 'Requirements', type: 'list', item: 'requirement' },
        { key: 'audience', label: 'Who should join', type: 'rows', item: 'audience', fields: titled },
        notFor,
        { key: 'includes', label: "What's included", type: 'list', item: 'line', help: 'Shown beside the price.' },
        { ...facts, help: 'Shown with the batch information, such as Where: Online.' }, faqs,
      ] },
      { title: 'Class cover', side: true, fields: banner('Banner', 'any horizontal image, 1600 px wide or more') },
      relatedGroup,
      metaGroup,
      samples,
    ],
  },
  batches: {
    label: 'Batches', one: 'batch', path: 'batches', publishable: true, ratio: '4 / 3', priced: true,
    blank: { currency: 'INR', priceUnit: 'month', timezone: 'Asia/Kolkata', duration: 60, availability: 'open', ...bannerDefaults, days: [] },
    groups: [
      { title: 'Batch', fields: [
        { key: 'title', label: 'Batch name', type: 'text', required: true, placeholder: 'For example, Beginner, weekday evenings' },
        { key: 'slug', label: 'URL slug', type: 'slug', from: 'title', required: true },
        { key: 'level', label: 'Level', type: 'select', options: allLevels, width: 'half', empty: 'Same as the class' },
        { key: 'instructorId', label: 'Instructor', type: 'relation', to: 'instructors', width: 'half', empty: 'Same as the class' },
      ] },
      { title: 'Intro video', fields: [{ key: 'introVideoUrl', label: 'YouTube link of the intro video', type: 'youtube', placeholder: 'https://youtu.be/...', help: 'It plays at the top of the page when this batch is chosen. On YouTube, set Visibility to Unlisted and keep Allow embedding on. Leave empty to show the image only.' }] },
      { title: 'Schedule', fields: [
        { key: 'days', label: 'Days', type: 'days', options: weekDays, help: 'Leave empty for flexible timing.' },
        { key: 'startTime', label: 'Start time', type: 'time', width: 'half' },
        { key: 'duration', label: 'Class duration in minutes', type: 'number', min: 1, width: 'half' },
        { key: 'timezone', label: 'Time zone', type: 'select', options: zones, width: 'half', plain: true },
        { key: 'startDate', label: 'First class', type: 'date', width: 'half', help: 'Leave empty to show "Date to be announced".' },
      ] },
      { title: 'Places', fields: [
        { key: 'availability', label: 'Availability', type: 'select', options: pairs(availability), width: 'half', plain: true },
        { key: 'capacity', label: 'Batch capacity', type: 'number', min: 1, width: 'half', help: 'Optional.' },
        { ...facts, label: 'Other details', help: 'Anything else about this batch, such as Platform: Zoom.' },
      ] },
      { title: 'Price and enrolment', fields: [
        ...pricing.slice(0, 2),
        { key: 'priceUnit', label: 'The price is', type: 'select', options: pairs(priceUnits), width: 'half', plain: true },
        { key: 'packageDetails', label: 'Package details', type: 'text', placeholder: 'For example, 8 classes over 4 weeks' },
        { ...pricing[2], label: 'Enrolment or payment link' },
      ] },
      offer,
      { title: 'Batch image', side: true, fields: banner('Banner', 'any horizontal image, 1600 px wide or more. Optional: the class banner is used when empty') },
      relatedGroup,
      samples,
    ],
  },
  instructors: {
    label: 'Instructors', one: 'instructor', path: 'instructors', ratio: '1 / 1', nameKey: 'name',
    blank: {},
    groups: [
      { title: 'Profile', fields: [
        { key: 'name', label: 'Name', type: 'text', required: true },
        { key: 'slug', label: 'URL slug', type: 'slug', from: 'name', required: true },
        { key: 'role', label: 'Role', type: 'text', placeholder: 'For example, Guitar instructor' },
        { key: 'shortBio', label: 'Short biography', type: 'textarea', rows: 2, help: 'Shown on product pages.' },
        { key: 'bio', label: 'Full biography', type: 'textarea', rows: 6, help: 'Leave an empty line between paragraphs.' },
        { key: 'approach', label: 'Approach to teaching', type: 'list', item: 'point' },
      ] },
      { title: 'Profile photo', side: true, fields: [{ key: 'photoId', label: 'Photo', type: 'image', ratio: '1 / 1', person: { allowed: ['circle'], place: 'instructor', now: 'circle' }, best: '800 px or larger, any shape' }] },
      samples,
    ],
  },
  pages: {
    label: 'Pages', one: 'page', path: 'pages', fixed: true, blank: {},
    groups: [
      { title: 'Introduction', when: is('founder'), fields: [
        { key: 'title', label: 'Your name', type: 'text' },
        { key: 'signature', label: 'Signature beside the logo', type: 'text', width: 'half', placeholder: 'by Prateek Jha', help: 'Reads on from "Tarana Talks".' },
        { key: 'role', label: 'Role', type: 'text', width: 'half' },
        { key: 'headline', label: 'Opening line', type: 'text' },
        { key: 'intro', label: 'Biography', type: 'textarea', rows: 5, help: 'Shown in large type. Leave an empty line between paragraphs.' },
      ] },
      { title: 'Your story', when: is('founder'), fields: [
        { key: 'storyTitle', label: 'Heading', type: 'text' },
        { key: 'story', label: 'Your journey, and why you started Tarana Talks', type: 'textarea', rows: 9, help: 'Leave an empty line between paragraphs.' },
      ] },
      { title: 'Vision and mission', when: is('founder'), fields: [
        { key: 'visionTitle', label: 'Heading', type: 'text' },
        { key: 'vision', label: 'Vision', type: 'textarea', rows: 4 },
        { key: 'mission', label: 'Mission', type: 'textarea', rows: 3 },
      ] },
      { title: 'Philosophy and closing', when: is('founder'), fields: [
        { key: 'philosophyTitle', label: 'Heading', type: 'text' },
        { key: 'philosophy', label: 'Beliefs', type: 'rows', item: 'belief', fields: titled },
        { key: 'closing', label: 'Closing message', type: 'textarea', rows: 4 },
      ] },
      { title: 'Your photograph', side: true, when: is('founder'), fields: [{ key: 'photoId', label: 'Photograph', type: 'image', ratio: '4 / 5', person: { allowed: ['circle', 'square', 'portrait', 'landscape'], place: 'founder', now: 'portrait' }, best: '1200 px or larger, any shape' }] },

      { title: 'Achievement', when: is('achievement'), fields: [
        { key: 'on', label: 'Show this section on the homepage', type: 'switch', blank: true },
        { key: 'number', label: 'Number in 3D', type: 'text', width: 'half', placeholder: '1,000+', help: 'Figures, commas and a plus sign. It counts up to this number.' },
        { key: 'title', label: 'Line below the number', type: 'text' },
        { key: 'text', label: 'Supporting message', type: 'textarea', rows: 3 },
        { key: 'stats', label: 'Smaller figures (optional)', type: 'rows', item: 'figure', help: 'Up to three. Add only figures you can prove. Leave this empty to show none.', fields: [{ key: 'value', label: 'Figure', type: 'text', width: 'half', placeholder: 'For example, 10+' }, { key: 'label', label: 'What it counts', type: 'text', width: 'half', placeholder: 'For example, Years of teaching' }] },
      ] },

      { title: 'How to get your certificate', when: is('certificate-guide'), fields: [
        { key: 'on', label: 'Show this section on course and live class pages', type: 'switch', blank: true },
        { key: 'title', label: 'Heading', type: 'text' },
        { key: 'text', label: 'Description', type: 'textarea', rows: 4 },
        { key: 'steps', label: 'Steps', type: 'rows', item: 'step', help: 'Write your exact certification rules here once you have decided them.', fields: titled },
        { key: 'note', label: 'Who qualifies', type: 'textarea', rows: 2, help: 'Keep it clear that buying alone does not earn a certificate.' },
      ] },
      { title: 'Highlighted message', when: is('certificate-guide'), fields: [
        { key: 'highlightTitle', label: 'Heading', type: 'text' },
        { key: 'highlight', label: 'Message', type: 'textarea', rows: 3 },
      ] },

      { title: 'Payment assistance', when: is('payment-help'), fields: [
        { key: 'buttonOn', label: 'Show the floating Help button', type: 'switch', blank: true },
        { key: 'manualOn', label: 'Enable UPI payment assistance', type: 'switch', blank: true, help: 'Off: the panel offers WhatsApp support only.' },
        { key: 'title', label: 'Heading', type: 'text' },
        { key: 'intro', label: 'Introduction', type: 'textarea', rows: 3 },
      ] },
      { title: 'UPI details', when: is('payment-help'), fields: [
        { key: 'upiId', label: 'UPI ID', type: 'text', width: 'half', placeholder: 'name@bank' },
        { key: 'upiNumber', label: 'UPI mobile number', type: 'text', width: 'half', placeholder: '98765 43210', help: 'The number linked to your UPI account. Customers copy it exactly as typed here.' },
        { key: 'upiName', label: 'Name shown to the payer', type: 'text', width: 'half' },
        { key: 'qrOn', label: 'Show the QR code', type: 'switch', blank: true },
        { key: 'markOn', label: 'Show the UPI brand mark', type: 'switch', blank: true },
        { key: 'upiIdOn', label: 'Show the UPI ID', type: 'switch', blank: true },
        { key: 'upiNumberOn', label: 'Show the UPI number', type: 'switch', blank: true },
      ] },
      { title: 'Payment instructions', when: is('payment-help'), fields: [
        { key: 'instructions', label: 'Steps for the customer', type: 'list', item: 'step', help: 'When the money arrives, add it under CRM, Direct payments, and choose Verify. The product is sent only after that.' },
      ] },
      { title: 'Support', when: is('payment-help'), fields: [
        { key: 'whatsapp', label: 'WhatsApp support number', type: 'text', width: 'half', placeholder: '+91 98765 43210' },
        { key: 'email', label: 'Support email', type: 'text', width: 'half' },
      ] },
      { title: 'UPI QR code', side: true, when: is('payment-help'), fields: [{ key: 'photoId', label: 'QR code image', type: 'image', ratio: '1 / 1', fit: 'contain', best: '1000 x 1000 px, square, cropped close to the code' }] },
      { title: 'UPI brand mark', side: true, when: is('payment-help'), fields: [{ key: 'markId', label: 'Brand mark image', type: 'image', ratio: '5 / 2', fit: 'contain', best: 'a wide PNG with a clear or white background. It appears directly below the QR code' }] },

      { title: 'Udyam section', when: is('business-verification'), fields: [
        { key: 'on', label: 'Show the Udyam section on the website', type: 'switch', blank: true },
        { key: 'footerOn', label: 'Show the small line in the footer', type: 'switch', blank: true },
        { key: 'title', label: 'Heading', type: 'text' },
        { key: 'text', label: 'Description', type: 'textarea', rows: 4, help: 'Say that the business is registered. Do not say that the government approves, guarantees or backs it.' },
      ] },
      { title: 'Registration details', when: is('business-verification'), fields: [
        { key: 'businessName', label: 'Registered business name', type: 'text', width: 'half' },
        { key: 'registrationNumber', label: 'Udyam registration number', type: 'text', width: 'half', placeholder: 'UDYAM-XX-00-0000000' },
        { key: 'details', label: 'Other details', type: 'rows', item: 'detail', help: 'Copy these exactly from your certificate.', fields: [{ key: 'label', label: 'Label', type: 'text', width: 'half' }, { key: 'value', label: 'Value', type: 'text', width: 'half' }] },
      ] },
      { title: 'Udyam certificate', when: is('business-verification'), fields: [
        { key: 'certificate', label: 'Official certificate (PDF)', type: 'document', help: 'Customers see every page exactly as uploaded, including any address, phone number and email printed on it. Up to 10 MB. Replacing it deletes the old file.' },
      ] },

      { title: 'Tribute', when: is('tribute'), fields: [
        { key: 'on', label: 'Show this section on the eBooks page', type: 'switch' },
        { key: 'title', label: 'Name', type: 'text' },
        { key: 'role', label: 'Description', type: 'text', width: 'half' },
        { key: 'years', label: 'Years', type: 'text', width: 'half' },
        { key: 'quote', label: 'Quotation', type: 'textarea', rows: 3, help: 'Use his exact words, and only from a source you can name.' },
        { key: 'source', label: 'Source', type: 'text' },
        { key: 'sourceUrl', label: 'Link to the source', type: 'url' },
      ] },
      { title: 'Photograph', side: true, when: is('tribute'), fields: [
        { key: 'photoId', label: 'Photograph', type: 'image', ratio: '4 / 5', person: { allowed: ['portrait', 'square', 'landscape'], place: 'tribute', now: 'square' }, best: '1500 px or larger. It is shown in black and white' },
        { key: 'photoCredit', label: 'Photographer or licence', type: 'text', help: 'Use only a photograph you have permission to publish.' },
      ] },
    ],
  },
  categories: {
    label: 'Instruments and categories', one: 'category', path: 'categories', nameKey: 'name',
    blank: { appliesTo: ['ebooks', 'courses', 'liveClasses'] },
    groups: [{ title: 'Category', fields: [
      { key: 'name', label: 'Name', type: 'text', required: true, placeholder: 'For example, Harmonium' },
      { key: 'slug', label: 'URL slug', type: 'slug', from: 'name', required: true },
      { key: 'appliesTo', label: 'Offer this in', type: 'checks', options: [{ value: 'ebooks', label: 'eBooks' }, { value: 'courses', label: 'Courses' }, { value: 'liveClasses', label: 'Live Classes' }] },
      { key: 'position', label: 'Order in filters', type: 'number', min: 1, width: 'half', help: 'Lower numbers come first.' },
    ] }],
  },
}

export const nameOf = (collection, record) => record[schemas[collection].nameKey || 'title'] || 'Untitled'
/** The fields that apply to a record. Without one, every field. */
export const fieldsOf = (collection, record) => schemas[collection].groups.filter((g) => !record || !g.when || g.when(record)).flatMap((g) => g.fields)
export const byPath = (path) => Object.keys(schemas).find((k) => schemas[k].path === path)
