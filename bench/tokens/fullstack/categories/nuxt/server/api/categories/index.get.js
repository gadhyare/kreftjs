// GET /api/categories?q=&status=&parentId=&sort=&page=
export default defineEventHandler((event) => listCategories(getQuery(event)))
