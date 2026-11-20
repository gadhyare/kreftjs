const { response, slug } = require('kreftjs/server')
const Category = require('../../Models/Category')

// part: filters
const SORTS = { newest: ['id', 'desc'], oldest: ['id', 'asc'], name: ['name', 'asc'], '-name': ['name', 'desc'] }
// /part

// Route.apiResource('categories', CategoryController)  in routes/api.js
class CategoryController {
  // GET /api/categories?q=&status=&parent_id=&sort=&page=
  async index(req) {
    // part: filters
    const q = req.string('q').trim()
    const parent = req.input('parent_id')
    const [column, direction] = SORTS[req.input('sort')] || SORTS.newest
    // /part
    return Category.with('parent')
      // part: filters
      .when(q, (query) => query.whereLike('name', `%${q}%`))
      .when(req.input('status'), (query, status) => query.where('status', status))
      .when(parent === 'none', (query) => query.whereNull('parent_id'))
      .when(parent && parent !== 'none', (query) => query.where('parent_id', parent))
      .orderBy(column, direction)
      .paginate(10, req.integer('page', 1))
      // /part
  }

  // GET /api/categories/options: every category, for the parent menus
  async options() {
    return Category.query().select('id', 'name').orderBy('name').get()
  }

  // POST /api/categories
  async store(req) {
    return response(await Category.create(await this.validated(req)), 201)
  }

  // GET /api/categories/{id}
  async show(req, id) {
    return Category.with('parent', 'children').findOrFail(id)
  }

  // PUT /api/categories/{id}
  async update(req, id) {
    const category = await Category.findOrFail(id)
    return category.update(await this.validated(req, category))
  }

  // DELETE /api/categories/{id}: its subcategories lose their parent
  async destroy(req, id) {
    await (await Category.findOrFail(id)).delete()
  }

  // the checked fields; an empty slug is made from the name (a new category) or kept (an edit)
  async validated(req, category) {
    const data = await req.validate({
      name: 'required|string|max:100',
      slug: `nullable|alpha_dash|max:120|unique:categories,slug,${category ? category.id : 'NULL'}`,
      description: 'nullable|string|max:1000',
      status: 'required|in:active,hidden',
      parent_id: ['nullable', 'integer', 'exists:categories,id', (field, value, fail) => category && value == category.id && fail('A category cannot be its own parent.')],
    })
    data.parent_id = data.parent_id || null
    data.slug = data.slug || (category ? category.slug : await slug.unique(Category, 'slug', data.name))
    return data
  }
}

module.exports = CategoryController
