
const express = require('express');

const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');

const autoPaySubscriptionValidation = require('../../validations/autoPaySubscription.validation');
const autoPaySubscriptionController = require('../../controllers/autoPaySubscription.controller');

const router = express.Router();

// Create subscription - authenticated customer
router.post(
  '/',
  auth(),
  validate(autoPaySubscriptionValidation.createAutoPaySubscription),
  autoPaySubscriptionController.createAutoPaySubscription
);

// Get logged-in customer's subscriptions
router.get(
  '/my-subscriptions',
  auth(),
  autoPaySubscriptionController.getMyAutoPaySubscriptions
);

// Admin - get all subscriptions (permission required)
router.get(
  '/',
  auth('getAutoPaySubscriptions'),
  validate(autoPaySubscriptionValidation.listAutoPaySubscriptions),
  autoPaySubscriptionController.getAutoPaySubscriptions
);

// Get individual subscription (ownership must be checked in service)
router.get(
  '/:subscriptionId',
  auth(),
  validate(autoPaySubscriptionValidation.getAutoPaySubscription),
  autoPaySubscriptionController.getAutoPaySubscription
);

// Cancel own subscription (ownership must be checked in service)
router.post(
  '/:subscriptionId/cancel',
  auth(),
  validate(autoPaySubscriptionValidation.cancelAutoPaySubscription),
  autoPaySubscriptionController.cancelAutoPaySubscription
);

module.exports = router;
