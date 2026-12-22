/** Extract the production preview query for the live PostgreSQL acceptance suite.
 * Prisma.sql binds the category IDs; pg uses the equivalent $1 placeholder.
 * Keep this explicit so a query refactor fails with a useful message.
 */
export function previewSqlFromSource(source) {
   const query = source.match(/Prisma\.sql\s*`([^`]+)`/)?.[1]
   if (!query || !query.includes('${ids}')) {
      throw new Error('Cannot find the Prisma.sql category preview with its ids parameter')
   }
   return query.replace('${ids}', '$1')
}
