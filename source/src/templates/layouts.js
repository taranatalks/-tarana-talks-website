/**
 * PAGE STRUCTURE FOR EACH PRODUCT TYPE
 * The order of sections in the main column. Move, remove or add a key to change every
 * page of that type at once. Keys refer to templates/sections/index.jsx.
 * A section with no content is left out by itself. The free preview is not in this list: it always
 * comes first, right under the price (see DetailLayout.jsx).
 */
export const layouts = {
  ebooks: ['about', 'outcomes', 'contents', 'author', 'fit', 'steps'],
  courses: ['about', 'introduction', 'outcomes', 'curriculum', 'instructor', 'benefits', 'fit', 'requirements', 'steps'],
  liveClasses: ['batches', 'about', 'outcomes', 'structure', 'schedule', 'batchInfo', 'instructor', 'fit', 'requirements', 'steps'],
}
