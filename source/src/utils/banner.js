/** How a course, class or batch banner is shown. Set in the dashboard, with defaults that suit any horizontal image. */
export const bannerDefaults = { coverFit: 'contain', coverScale: 88, coverX: 50, coverY: 50 }
const within = (v, low, high, blank) => (v == null || v === '' || !Number.isFinite(Number(v)) ? blank : Math.min(high, Math.max(low, Number(v))))

export const bannerOf = (item) => ({
  fit: item?.coverFit === 'cover' ? 'cover' : 'contain',
  scale: within(item?.coverScale, 85, 100, bannerDefaults.coverScale),
  x: within(item?.coverX, 0, 100, 50),
  y: within(item?.coverY, 0, 100, 50),
})
