/**
 * PAGE STRUCTURE FOR EACH PRODUCT TYPE
 * The order of sections in the main column. Move, remove or add a key to change every
 * page of that type at once. Keys refer to templates/sections/index.jsx.
 * A section with no content is left out by itself.
 */
export const layouts = {
  ebooks: ['outcomes', 'contents', 'preview', 'audience', 'author'],
  courses: ['introduction', 'outcomes', 'curriculum', 'requirements', 'audience', 'benefits', 'instructor'],
  liveClasses: ['batches', 'instructor', 'outcomes', 'structure', 'schedule', 'batchInfo', 'requirements', 'audience'],
}
