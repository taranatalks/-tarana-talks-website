/**
 * FIXED CHOICES used in filters and in the dashboard's dropdowns.
 * Instruments and categories are not here: they are managed in the dashboard.
 */
export const levels = ['Beginner', 'Intermediate', 'Advanced']
export const allLevels = ['All levels', 'Beginner', 'Beginner to intermediate', 'Intermediate', 'Intermediate to advanced', 'Advanced']
export const classTypes = ['Group', 'One-on-one', 'Workshop']
export const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const currencies = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD', 'SGD']

export const availability = {
  open: 'Open for enrolment',
  few: 'Few places left',
  waitlist: 'Waiting list',
  full: 'Full',
  soon: 'Opening soon',
}
export const priceUnits = {
  month: 'per month',
  class: 'per class',
  package: 'for the package',
  course: 'for the full programme',
}

/** "Choose something else if you want", used when a product has no lines of its own in the dashboard. */
export const notFor = {
  ebooks: ['A printed book. This is a PDF, and nothing is shipped.', 'Video lessons or live feedback on your playing.'],
  courses: ['Someone to correct you live. The lessons are recorded.', 'A fixed weekly timetable.'],
  liveClasses: ['To learn at any hour. Classes run at a set time.', 'Recorded lessons only.'],
}
const details = { title: 'Enter your details', detail: 'Your name, email and phone number, so we know where to send everything.' }
const pay = { title: 'Pay securely', detail: 'Through Razorpay, with any UPI app, a card or net banking.' }
export const steps = {
  ebooks: [details, pay, { title: 'Open your eBook', detail: 'The link comes to your email, usually within 10 minutes.' }],
  courses: [details, pay, { title: 'Start lesson one', detail: 'The link to all lessons comes to your email, usually within 10 minutes.' }],
  liveClasses: [details, pay, { title: 'Join your class', detail: 'Your Student ID and joining details come to your email, usually within 10 minutes.' }],
}
