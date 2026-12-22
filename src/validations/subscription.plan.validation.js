const Joi = require('joi');
const { objectId } = require('./custom.validation');

const ALL_VALIDITY_TYPES = ['minutes', 'days', 'months', 'years'];
const TRIAL_VALIDITY_TYPES = ['minutes', 'days'];

const createSubscriptionPlan = {
  body: Joi.object().keys({
    planName: Joi.string().trim().required(),

    planCode: Joi.string().trim().uppercase().required(),

    description: Joi.string().allow('').optional(),

    // Free Trial plan: price is forced to 1 by the model
    isFreeTrialPlan: Joi.boolean().default(false),

    amount: Joi.when('isFreeTrialPlan', {
      is: true,
      then: Joi.number().min(0).default(1),
      otherwise: Joi.number().min(0).required(),
    }),

    discountType: Joi.string().valid('percentage', 'fixed').default('percentage'),

    discountValue: Joi.number().min(0).default(0),

    currency: Joi.string().default('INR'),

    validity: Joi.number().integer().min(1).required(),

    // Trial: minutes or days only. Paid plan: minutes, days, months or years.
    validityType: Joi.when('isFreeTrialPlan', {
      is: true,
      then: Joi.string().valid(...TRIAL_VALIDITY_TYPES).required(),
      otherwise: Joi.string().valid(...ALL_VALIDITY_TYPES).required(),
    }),

    features: Joi.array().items(Joi.string()),

    maxProducts: Joi.number().integer().min(0).default(0),

    maxOrders: Joi.number().integer().min(0).default(0),

    maxUsers: Joi.number().integer().min(1).default(1),

    isPopular: Joi.boolean().default(false),

    isRecommended: Joi.boolean().default(false),

    status: Joi.string().valid('active', 'inactive').default('active'),

    createdBy: Joi.string().optional(),

    updatedBy: Joi.string().optional(),
  }),
};

const getSubscriptionPlans = {
  query: Joi.object().keys({
    planName: Joi.string(),
    planCode: Joi.string(),
    status: Joi.string().valid('active', 'inactive'),
    isPopular: Joi.boolean(),
    isRecommended: Joi.boolean(),
    sortBy: Joi.string(),
    limit: Joi.number().integer(),
    page: Joi.number().integer(),
  }),
};

const getSubscriptionPlan = {
  params: Joi.object().keys({
    subscriptionPlanId: Joi.string().custom(objectId),
  }),
};

const updateSubscriptionPlan = {
  params: Joi.object().keys({
    subscriptionPlanId: Joi.required().custom(objectId),
  }),

  body: Joi.object()
    .keys({
      planName: Joi.string().trim(),

      planCode: Joi.string().trim().uppercase(),

      description: Joi.string().allow(''),

      isFreeTrialPlan: Joi.boolean(),

      amount: Joi.number().min(0),

      discountType: Joi.string().valid('percentage', 'fixed'),

      discountValue: Joi.number().min(0),

      currency: Joi.string(),

      validity: Joi.number().integer().min(1),

      // The trial rule (minutes or days only) is enforced in the service and model,
      // because an update may not include isFreeTrialPlan.
      validityType: Joi.string().valid(...ALL_VALIDITY_TYPES),

      features: Joi.array().items(Joi.string()),

      maxProducts: Joi.number().integer().min(0),

      maxOrders: Joi.number().integer().min(0),

      maxUsers: Joi.number().integer().min(1),

      isPopular: Joi.boolean(),

      isRecommended: Joi.boolean(),

      status: Joi.string().valid('active', 'inactive'),

      updatedBy: Joi.string(),
    })
    .min(1),
};

const deleteSubscriptionPlan = {
  params: Joi.object().keys({
    subscriptionPlanId: Joi.string().custom(objectId),
  }),
};

const changeStatus = {
  params: Joi.object().keys({
    subscriptionPlanId: Joi.string().custom(objectId),
  }),

  body: Joi.object().keys({
    status: Joi.string().valid('active', 'inactive').required(),
  }),
};

module.exports = {
  createSubscriptionPlan,
  getSubscriptionPlans,
  getSubscriptionPlan,
  updateSubscriptionPlan,
  deleteSubscriptionPlan,
  changeStatus,
};