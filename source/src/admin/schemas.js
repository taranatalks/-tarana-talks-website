/**
 * DASHBOARD FORMS
 * Each collection lists its field groups. The editor, validation and saving all read
 * this file, so adding a field to a form means adding one line here, and showing it
 * on the public page means using it in templates/sections.
 *
 * Field types: text, textarea, number, money, url, slug, date, time, select, relation,
 * days, checks, switch, datetime (kept as one moment, typed in India time), image, list (lines of text), rows (repeating groups of `fields`),
 * tags (removable labels).
 * `width: 'half'` puts two fields side by side. `side: true` groups sit beside the form.
 */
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
  { key: 'price', label: 'Price', type: 'money', width: 'half', help: 'Your regular price. Use 0 for free. Leave empty to show "Price to be announced".' },
  { key: 'currency', label: 'Currency', type: 'select', options: currencies, width: 'half', plain: true },
  { key: 'paymentUrl', label: 'Payment link', type: 'url', help: 'Not needed. Your website checkout takes the payment.' },
]
/** While an offer runs, customers see and pay the offer price, and the regular price is crossed out. */
const offer = { title: 'Limited-time offer', fields: [
  { key: 'offerOn', label: 'Run an offer', type: 'switch', help: 'The Price above becomes the original price, shown crossed out. When the offer ends, the website goes back to it by itself.' },
  { key: 'offerPrice', label: 'Offer price', type: 'money', width: 'half', when: (r) => r.offerOn, help: 'What customers pay during the offer. It must be lower than the Price above.' },
  { key: 'offerEndsAt', label: 'Offer ends', type: 'datetime', when: (r) => r.offerOn, help: 'India time. Everyone sees the same end, and refreshing the page does not restart it. Leave empty for an offer without an end.' },
  { key: 'offerTimer', label: 'Show the countdown timer', type: 'switch', when: (r) => r.offerOn, blank: true },
] }
const coverFit = { key: 'coverFit', label: 'How the image fits', type: 'select', plain: true, options: [{ value: 'cover', label: 'Fill the frame' }, { value: 'contain', label: 'Show the whole image' }] }
const samples = { title: 'Hidden until you confirm', side: true, when: (r) => r.placeholders?.length > 0, fields: [{ key: 'placeholders', label: 'Example details', type: 'tags', help: 'These were written as examples, so visitors do not see them. Check each one, then remove its label here to show it on the page.' }] }

export const schemas = {
  ebooks: {
    label: 'eBooks', one: 'eBook', path: 'ebooks', publishable: true, featurable: true, ratio: '3 / 4', priced: true,
    blank: { currency: 'INR', coverStyle: 'book', coverFit: 'cover', level: 'All levels', facts: [{ label: 'Format', value: 'PDF' }] },
    groups: [
      { title: 'Basics', fields: [...basics('eBook title'), ...relations('Author', allLevels)] },
      { title: 'Price and purchase', fields: pricing },
      offer,
      { title: 'About this eBook', fields: [
        { key: 'includes', label: "What's included", type: 'list', item: 'line', help: 'Shown beside the price.' },
        { key: 'outcomes', label: 'What readers will learn', type: 'list', item: 'outcome' },
        { key: 'contents', label: "What's inside", type: 'rows', item: 'chapter', fields: titled },
        { key: 'audience', label: "Who it's for", type: 'rows', item: 'audience', fields: titled },
        facts, faqs,
      ] },
      { title: 'Preview images', fields: [{ key: 'previewPages', label: 'Pages visitors can look at', type: 'rows', item: 'page', fields: [{ key: 'imageId', label: 'Image', type: 'image', ratio: '3 / 4' }, { key: 'caption', label: 'Caption', type: 'text' }] }] },
      { title: 'Cover image', side: true, fields: [
        { key: 'coverId', label: 'Cover', type: 'image', ratio: '3 / 4', best: '1200 x 1600 px, upright' },
        { key: 'coverStyle', label: 'How the cover is shown', type: 'select', plain: true, options: [{ value: 'book', label: 'As a 3D book' }, { value: 'flat', label: 'Exactly as uploaded' }] },
        coverFit,
      ] },
      samples,
    ],
  },
  courses: {
    label: 'Courses', one: 'course', path: 'courses', publishable: true, featurable: true, ratio: '16 / 10', priced: true,
    blank: { currency: 'INR', coverFit: 'cover', level: 'Beginner', facts: [{ label: 'Format', value: 'Pre-recorded video' }] },
    groups: [
      { title: 'Basics', fields: [...basics('Course title'), ...relations('Instructor', levels), { key: 'duration', label: 'Course duration', type: 'text', width: 'half', placeholder: 'For example, 8 hours of video' }] },
      { title: 'Price and purchase', fields: pricing },
      offer,
      { title: 'Curriculum', fields: [{ key: 'curriculum', label: 'Modules', type: 'rows', item: 'module', fields: [{ key: 'title', label: 'Module title', type: 'text' }, { key: 'lessons', label: 'Lessons', type: 'list', item: 'lesson' }] }] },
      { title: 'About this course', fields: [
        { key: 'introduction', label: 'Course introduction', type: 'textarea', rows: 5, help: 'Optional. Leave an empty line between paragraphs.' },
        { key: 'previewVideoUrl', label: 'Preview video link', type: 'url' },
        { key: 'outcomes', label: 'What learners will achieve', type: 'list', item: 'outcome' },
        { key: 'requirements', label: 'Requirements', type: 'list', item: 'requirement' },
        { key: 'audience', label: 'Who should join', type: 'rows', item: 'audience', fields: titled },
        { key: 'benefits', label: 'Course benefits', type: 'rows', item: 'benefit', fields: titled },
        { key: 'includes', label: "What's included", type: 'list', item: 'line', help: 'Shown beside the price.' },
        facts, faqs,
      ] },
      { title: 'Course cover', side: true, fields: [{ key: 'coverId', label: 'Cover', type: 'image', ratio: '16 / 10', best: '1600 x 1000 px, landscape' }, coverFit] },
      samples,
    ],
  },
  liveClasses: {
    label: 'Live Classes', one: 'live class', path: 'live-classes', publishable: true, featurable: true, ratio: '4 / 3',
    blank: { coverFit: 'cover', classType: 'Group', level: 'Beginner' },
    groups: [
      { title: 'Basics', fields: [...basics('Class title'), { key: 'classType', label: 'Class type', type: 'select', options: classTypes, width: 'half' }, ...relations('Instructor', allLevels)] },
      { title: 'About this class', fields: [
        { key: 'outcomes', label: 'What learners will achieve', type: 'list', item: 'outcome' },
        { key: 'structure', label: 'Class structure', type: 'rows', item: 'part', fields: [{ key: 'title', label: 'Part', type: 'text', width: 'half' }, { key: 'minutes', label: 'Minutes', type: 'number', width: 'half' }, { key: 'detail', label: 'Description', type: 'text' }] },
        { key: 'requirements', label: 'Requirements', type: 'list', item: 'requirement' },
        { key: 'audience', label: 'Who should join', type: 'rows', item: 'audience', fields: titled },
        { key: 'includes', label: "What's included", type: 'list', item: 'line', help: 'Shown beside the price.' },
        { ...facts, help: 'Shown with the batch information, such as Where: Online.' }, faqs,
      ] },
      { title: 'Class cover', side: true, fields: [{ key: 'coverId', label: 'Cover', type: 'image', ratio: '4 / 3', best: '1600 x 1200 px, landscape' }, coverFit] },
      samples,
    ],
  },
  batches: {
    label: 'Batches', one: 'batch', path: 'batches', publishable: true, ratio: '4 / 3', priced: true,
    blank: { currency: 'INR', priceUnit: 'month', timezone: 'Asia/Kolkata', duration: 60, availability: 'open', coverFit: 'cover', days: [] },
    groups: [
      { title: 'Batch', fields: [
        { key: 'title', label: 'Batch name', type: 'text', required: true, placeholder: 'For example, Beginner, weekday evenings' },
        { key: 'slug', label: 'URL slug', type: 'slug', from: 'title', required: true },
        { key: 'level', label: 'Level', type: 'select', options: allLevels, width: 'half', empty: 'Same as the class' },
        { key: 'instructorId', label: 'Instructor', type: 'relation', to: 'instructors', width: 'half', empty: 'Same as the class' },
      ] },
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
      { title: 'Batch image', side: true, fields: [{ key: 'coverId', label: 'Image', type: 'image', ratio: '4 / 3', best: '1600 x 1200 px. Optional: the class cover is used when empty' }, coverFit] },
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
      { title: 'Profile photo', side: true, fields: [{ key: 'photoId', label: 'Photo', type: 'image', ratio: '1 / 1', best: '800 x 800 px, square' }] },
      samples,
    ],
  },
  pages: {
    label: 'Pages and payment help', one: 'page', path: 'pages', fixed: true, blank: {},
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
      { title: 'Your photograph', side: true, when: is('founder'), fields: [{ key: 'photoId', label: 'Photograph', type: 'image', ratio: '4 / 5', best: '1200 x 1500 px, upright' }] },

      { title: 'Payment help', when: is('payment-help'), fields: [
        { key: 'buttonOn', label: 'Show the floating "Having payment issues?" button', type: 'switch' },
        { key: 'title', label: 'Heading', type: 'text' },
        { key: 'intro', label: 'Introduction', type: 'textarea', rows: 3 },
        { key: 'whatsapp', label: 'WhatsApp support number', type: 'text', width: 'half', placeholder: '+91 98765 43210' },
        { key: 'email', label: 'Support email', type: 'text', width: 'half' },
      ] },
      { title: 'Manual UPI payment', when: is('payment-help'), fields: [
        { key: 'manualOn', label: 'Offer manual UPI payment', type: 'switch', help: 'Add each payment under CRM, Direct payments, and verify it there. The product is sent only after you verify.' },
        { key: 'upiId', label: 'UPI ID', type: 'text', width: 'half', placeholder: 'name@bank' },
        { key: 'upiName', label: 'Name shown to the payer', type: 'text', width: 'half' },
        { key: 'instructions', label: 'Payment instructions', type: 'list', item: 'step' },
      ] },
      { title: 'QR code', side: true, when: is('payment-help'), fields: [{ key: 'photoId', label: 'UPI or Google Pay QR code', type: 'image', ratio: '1 / 1', best: '1000 x 1000 px, square, cropped close to the code' }] },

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
        { key: 'photoId', label: 'Photograph', type: 'image', ratio: '4 / 5', best: '1500 px or larger. It is shown in black and white' },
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
