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
    // Country code and digits only.
    number: '918709268496',
    partnerMessage:
      "Hello Tarana Talks! I'm interested in becoming a partner. I'd like to know more about the partnership opportunities.",
  },

  // A value left empty is not shown.
  contact: { email: 'contact@taranatalks.com', phone: '+91 87092 68496', location: '' },
  social: [
    { label: 'Instagram', url: '' },
    { label: 'YouTube', url: '' },
    { label: 'Facebook', url: '' },
  ],

  // A small lock icon beside the copyright line that opens /admin.
  // Set to false to reach the dashboard by its address only.
  showAdminLink: true,
}

/** "Combo Offers" joins the menu by itself while at least one is on sale. */
export const navigationFor = (content) => navigation.flatMap((n) => (n.to === '/courses' && content.combos?.length ? [n, { to: '/combos', label: 'Combo Offers' }] : [n]))
export const navigation = [
  { label: 'Home', to: '/' },
  { label: 'eBooks', to: '/ebooks' },
  { label: 'Courses', to: '/courses' },
  { label: 'Live Classes', to: '/live-classes' },
  { label: 'Become a Partner', to: '/become-a-partner' },
]
