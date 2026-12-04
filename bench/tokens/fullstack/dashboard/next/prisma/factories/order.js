import { faker } from '@faker-js/faker'

export function makeOrder(overrides = {}) {
  return {
    orderNumber: 'ORD-' + faker.number.int({ min: 1000, max: 9999 }),
    customer: faker.person.fullName(),
    total: Number((faker.number.int({ min: 25, max: 950 }) + 0.99).toFixed(2)),
    status: faker.helpers.arrayElement(['paid', 'pending', 'refunded']),
    channel: faker.helpers.arrayElement(['web', 'mobile', 'pos']),
    ...overrides,
  }
}
