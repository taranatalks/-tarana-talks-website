/** The words of the achievement section. The dashboard (Pages, Achievement on the homepage) replaces them. */
export const achievement = {
  on: true,
  number: '1,000+',
  title: 'Students Taught in the Last 2 Years',
  text: 'Helping aspiring musicians find their rhythm, build their skills and grow through the joy of music.',
  // Only figures you can stand behind: { value: '10', label: 'Years of teaching' }
  stats: [],
}
/** The figures exist in 3D for these characters only. */
export const numberOk = (text = '') => /^\d{1,3}(,\d{2,3})*\+?$|^\d{1,7}\+?$/.test(text.trim())
