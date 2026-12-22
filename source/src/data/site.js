/**
 * SITE SETTINGS
 * Everything that is shared by the whole website lives here.
 */
export const site = {
  name: 'Tarana Talks',

  // Your live address, without a trailing slash, e.g. 'https://taranatalks.com'.
  // Used for canonical links, social previews and the sitemap. Leave empty until you have one.
  url: 'https://taranatalks.com',

  description:
    'Tarana Talks is a music education platform for eBooks, online courses and live classes, made by independent music educators.',
  ogImage: '/assets/og-image.jpg',

  currency: 'INR',
  locale: 'en-IN',

  whatsapp: {
    // [INSERT WHATSAPP NUMBER] with country code and digits only, e.g. '919876543210'.
    // While this is empty, WhatsApp buttons open WhatsApp with the message filled in
    // and let the visitor pick a chat.
    number: '',
    partnerMessage:
      "Hello Tarana Talks! I'm interested in becoming a partner. I'd like to know more about the partnership opportunities.",
  },

  // Leave a value empty to show it as "to be added" in the footer.
  contact: { email: '', phone: '', location: '' },
  social: [
    { label: 'Instagram', url: '' },
    { label: 'YouTube', url: '' },
    { label: 'Facebook', url: '' },
  ],

  // Shows small "Sample" labels beside prices, dates and other placeholder details.
  // Set to false once your real information is in place.
  showSampleLabels: true,

  // A small lock icon beside the copyright line that opens /admin.
  // Set to false to reach the dashboard by its address only.
  showAdminLink: true,
}

export const navigation = [
  { label: 'Home', to: '/' },
  { label: 'eBooks', to: '/ebooks' },
  { label: 'Courses', to: '/courses' },
  { label: 'Live Classes', to: '/live-classes' },
  { label: 'Become a Partner', to: '/become-a-partner' },
]
