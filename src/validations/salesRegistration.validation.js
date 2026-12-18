// const Joi = require('joi');
// const { objectId, password } = require('./custom.validation');

// const createSalesRegistration = {
//   body: Joi.object({
//     promoCode: Joi.string().trim().allow('').optional(),
//     subscriptionId: Joi.string().required().custom(objectId),

//     discountType: Joi.string().valid('percentage', 'fixed').required(),

//     discountValue: Joi.number().min(0).required(),
//     discountDurationCycles: Joi.number().integer().min(1).max(120).default(1),
//     discountMaxUses: Joi.number().integer().min(1).max(100).required(),

//     remarks: Joi.string().allow('').max(500),

//     customer: Joi.object({
//       fullName: Joi.string().required(),

//       email: Joi.string().email().lowercase().required(),

//       password: Joi.string().required().custom(password),

//       companyName: Joi.string().allow(''),

//       mobileNumber: Joi.string()
//         .pattern(/^[0-9]{10}$/)
//         .required(),

//       contryCode: Joi.string().allow(''),

//       userCategory: Joi.string().valid('setwise', 'orderwise').default('orderwise'),

//       role: Joi.string().valid('manufacture', 'wholesaler', 'retailer', 'channelPartner').required(),
//     }).required(),
//   }),
// };

// const getSalesRegistrations = {
//   query: Joi.object({
//     search: Joi.string().allow(''),
//     customerRole: Joi.string().valid('manufacture', 'wholesaler', 'retailer', 'channelPartner'),
//     status: Joi.string().valid('active', 'completed', 'expired', 'cancelled'),
//     salesmanId: Joi.string().custom(objectId),
//     page: Joi.number().integer().min(1),
//     limit: Joi.number().integer().min(1).max(100),
//     sortBy: Joi.string(),
//   }),
// };

// module.exports = {
//   createSalesRegistration,
//   getSalesRegistrations,
// };

const Joi = require('joi');
const { objectId, password } = require('./custom.validation');

const discountTypes = ['percentage', 'fixed'];

const createSalesRegistration = {
  body: Joi.object({
    promoCode: Joi.string().trim().allow('').optional(),

    // Paid plan the customer will be billed for (always required).
    subscriptionId: Joi.string().required().custom(objectId),

    // Optional. When present, the customer first takes this Free Trial,
    // then the paid plan above starts after the trial ends.
    trialPlanId: Joi.string().custom(objectId).empty(['', null]).optional(),

    // Optional discount. Send discountType to give a discount; omit it for none.
    discountType: Joi.string().valid(...discountTypes).empty(['', null]).optional(),

    discountValue: Joi.number()
      .empty(['', null])
      .when('discountType', {
        is: Joi.exist(),
        then: Joi.number().greater(0).required(),
        otherwise: Joi.any().strip(),
      }),

    discountMaxUses: Joi.number()
      .empty(['', null])
      .when('discountType', {
        is: Joi.exist(),
        then: Joi.number().integer().min(1).max(100).required(),
        otherwise: Joi.any().strip(),
      }),

    discountDurationCycles: Joi.number()
      .empty(['', null])
      .when('discountType', {
        is: Joi.exist(),
        then: Joi.number().integer().min(1).max(120).default(1),
        otherwise: Joi.any().strip(),
      }),

    remarks: Joi.string().allow('').max(500),

    customer: Joi.object({
      fullName: Joi.string().required(),
      email: Joi.string().email().lowercase().required(),
      password: Joi.string().required().custom(password),
      companyName: Joi.string().allow(''),
      mobileNumber: Joi.string().pattern(/^[0-9]{10}$/).required(),
      contryCode: Joi.string().allow(''),
      userCategory: Joi.string().valid('setwise', 'orderwise').default('orderwise'),
      role: Joi.string().valid('manufacture', 'wholesaler', 'retailer', 'channelPartner').required(),
    }).required(),
  }),
};

const getSalesRegistrations = {
  query: Joi.object({
    search: Joi.string().allow(''),
    customerRole: Joi.string().valid('manufacture', 'wholesaler', 'retailer', 'channelPartner'),
    offerType: Joi.string().valid('direct_paid', 'trial_then_paid'),
    status: Joi.string().valid('active', 'completed', 'expired', 'cancelled'),
    salesmanId: Joi.string().custom(objectId),
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
    sortBy: Joi.string(),
  }),
};

module.exports = { createSalesRegistration, getSalesRegistrations };