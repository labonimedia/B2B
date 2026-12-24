const Joi = require('joi');
const { password, objectId } = require('./custom.validation');
const createUser = {
  body: Joi.object().keys({
    promoCode: Joi.string().optional(),

    email: Joi.string().required().email(),

    password: Joi.string().required().custom(password),
    
    fullName: Joi.string().required(),

    userCategory: Joi.string(),

    referralCode: Joi.string()
      .trim()
      .uppercase()
      .pattern(/^[A-Z0-9_-]{4,20}$/)
      .optional()
      .messages({
        'string.pattern.base':
          'Referral code must contain 4-20 characters (letters, numbers, _ or -)',
      }),

    mobileNumber: Joi.string(),

    role: Joi.string().required().valid(
      'superadmin',
      'manufacture',
      'wholesaler',
      'retailer',
      'channelPartner',
      'shopKeeper',
      'masteradmin',
      'sales',
      'weaverManufacture',
      'rawMaterialManager',
      'finishedGoodsManager',
      'productManager',
      'orderManager'
    ),

    createdBy: Joi.string().optional(),
  }),
};

const getUsers = {
  query: Joi.object().keys({
    fullName: Joi.string(),
    role: Joi.string(),
    refByEmail: Joi.string(),
    createdBy: Joi.string(),
    sortBy: Joi.string(),
    limit: Joi.number().integer(),
    page: Joi.number().integer(),
  }),
};

const getUser = {
  params: Joi.object().keys({
    userId: Joi.string().custom(objectId),
  }),
};

const updateUser = {
  params: Joi.object().keys({
    userId: Joi.required().custom(objectId),
  }),
  body: Joi.object()
    .keys({
      email: Joi.string().email(),
      password: Joi.string().custom(password),
      userCategory: Joi.string(),
      fullName: Joi.string(),
      lastPaymentId: Joi.string(),
      subscriptionExpiryDate: Joi.string(),
      subscriptionId: Joi.string(),
      subscriptionStartDate: Joi.string(),
      subscriptionStatus: Joi.string(),

    })
    .min(1),
};

const updateUserByEmail = {
  query: Joi.object().keys({
    email: Joi.string(),
  }),
  body: Joi.object()
    .keys({
      password: Joi.string().custom(password),
    })
    .min(1),
};

const deleteUser = {
  params: Joi.object().keys({
    userId: Joi.string().custom(objectId),
  }),
};

const updateSalesStatus = {
  params: Joi.object().keys({
    userId: Joi.string().required(),
  }),

  body: Joi.object().keys({
    isActive: Joi.boolean().required(),
  }),
};

module.exports = {
  createUser,
  getUsers,
  getUser,
  updateUser,
  updateUserByEmail,
  deleteUser,
  updateSalesStatus,
};
