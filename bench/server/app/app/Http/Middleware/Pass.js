// Does nothing, so the benchmark measures what a middleware itself costs.
module.exports = class Pass {
  handle(req, next) { return next(req) }
}
