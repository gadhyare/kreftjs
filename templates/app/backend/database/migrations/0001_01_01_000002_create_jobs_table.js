// The queue's tables: jobs waiting (kreft queue:work, or kreft dev, runs them), jobs that failed, and batches of jobs
module.exports = {
  up(schema) {
    schema.create('jobs', (table) => {
      table.id()
      table.string('queue').index()
      table.longText('payload')
      table.integer('attempts').default(0)
      table.integer('reserved_at').nullable()
      table.integer('available_at')
      table.integer('created_at')
    })
    schema.create('failed_jobs', (table) => {
      table.id()
      table.string('uuid').unique()
      table.string('queue')
      table.longText('payload')
      table.longText('exception')
      table.timestamp('failed_at').useCurrent()
    })
    schema.create('job_batches', (table) => {
      table.string('id').primary()
      table.string('name')
      table.integer('total_jobs')
      table.integer('pending_jobs')
      table.integer('failed_jobs')
      table.longText('failed_job_ids')
      table.longText('options').nullable()
      table.integer('cancelled_at').nullable()
      table.integer('created_at')
      table.integer('finished_at').nullable()
    })
  },
  down(schema) {
    schema.dropIfExists('job_batches')
    schema.dropIfExists('failed_jobs')
    schema.dropIfExists('jobs')
  },
}
