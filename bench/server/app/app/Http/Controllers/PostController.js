const Post = require('../../Models/Post')

module.exports = class PostController {
  show(req, id) { return Post.findOrFail(id) }
}
