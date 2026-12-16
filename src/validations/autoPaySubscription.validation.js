
const Joi = require('joi');

// ==========================================
// COMMON VALIDATION
// ==========================================

const objectId = Joi.string()
  .hex()
  .length(24);

const subscriptionStatuses = [
  'created',
  'authenticated',
  'active',
  'pending',
  'pending_cancel',
  'halted',
  'paused',
  'reauthorization_required',
  'cancelled',
  'completed',
  'expired',
  'failed',
];

// ==========================================
// CREATE AUTOPAY SUBSCRIPTION
// ==========================================

const createAutoPaySubscription = {
  body: Joi.object()
    .keys({
      // Selected plan: Free Trial or paid plan
      subscriptionPlanId: objectId.required(),

      // Required by service when selected plan is Free Trial
      nextPlanId: objectId.allow('', null).default(null),

      // Optional Sales Registration offer
      salesRegistrationId: objectId.allow('', null).default(null),

      // Number of paid billing cycles
      totalBillingCycles: Joi.number()
        .integer()
        .min(1)
        .max(100)
        .default(100),
    })
    .unknown(false),
};

// ==========================================
// CANCEL AUTOPAY SUBSCRIPTION
// ==========================================

const cancelAutoPaySubscription = {
  params: Joi.object().keys({
    subscriptionId: objectId.required(),
  }),

  body: Joi.object()
    .keys({
      cancelAtCycleEnd: Joi.boolean().default(true),
    })
    .unknown(false),
};

// ==========================================
// GET AUTOPAY SUBSCRIPTION BY ID
// ==========================================

const getAutoPaySubscription = {
  params: Joi.object().keys({
    subscriptionId: objectId.required(),
  }),
};

// ==========================================
// ADMIN: LIST AUTOPAY SUBSCRIPTIONS
// ==========================================

const listAutoPaySubscriptions = {
  query: Joi.object()
    .keys({
      status: Joi.string().valid(...subscriptionStatuses),

      userId: objectId,

      salesRegistrationId: objectId,

      page: Joi.number()
        .integer()
        .min(1)
        .default(1),

      limit: Joi.number()
        .integer()
        .min(1)
        .max(100)
        .default(10),

      sortBy: Joi.string()
        .pattern(/^[a-zA-Z0-9_]+:(asc|desc)$/)
        .default('createdAt:desc'),
    })
    .unknown(false),
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  createAutoPaySubscription,
  cancelAutoPaySubscription,
  getAutoPaySubscription,
  listAutoPaySubscriptions,
};
