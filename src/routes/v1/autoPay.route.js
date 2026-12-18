
const express = require('express');

const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');

const autoPayController = require('../../controllers/autoPay.controller');
const autoPaySubscriptionValidation = require('../../validations/autoPaySubscription.validation');

const router = express.Router();

// Create AutoPay subscription
router.post(
  '/create',
  auth(),
  validate(autoPaySubscriptionValidation.createAutoPaySubscription),
  autoPayController.createAutoPaySubscription
);

// Refresh subscription status from Razorpay
router.get(
  '/:subscriptionId/refresh',
  auth(),
  validate(autoPaySubscriptionValidation.getAutoPaySubscription),
  autoPayController.fetchRazorpaySubscription
);

// Cancel AutoPay subscription
router.post(
  '/:subscriptionId/cancel',
  auth(),
  validate(autoPaySubscriptionValidation.cancelAutoPaySubscription),
  autoPayController.cancelAutoPaySubscription
);

// Get individual AutoPay subscription
router.get(
  '/:subscriptionId',
  auth(),
  validate(autoPaySubscriptionValidation.getAutoPaySubscription),
  autoPayController.getAutoPaySubscription
);

router.get('/trial-eligibility', auth, autoPayController.getTrialEligibility);

module.exports = router;
