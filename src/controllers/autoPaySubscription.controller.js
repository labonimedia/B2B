
const catchAsync = require('../utils/catchAsync');
const httpStatus = require('http-status');

const autoPayService = require('../services/autoPay.service');
const autoPaySubscriptionService = require('../services/autoPaySubscription.service');

// ============================================================
// CREATE AUTOPAY SUBSCRIPTION
// POST /v1/auto-pay-subscriptions
// ============================================================

const createAutoPaySubscription = catchAsync(async (req, res) => {
  const {
    subscriptionPlanId,
    salesRegistrationId,
  } = req.body;

  const userId = req.user?._id || req.user?.id;

  const result = await autoPaySubscriptionService.createAutoPaySubscription({
    userId,
    subscriptionPlanId,
    salesRegistrationId: salesRegistrationId || null,
  });

  return res.status(httpStatus.CREATED).send({
    success: true,
    message: 'AutoPay subscription created successfully',
    data: result,
  });
});

// ============================================================
// GET MY AUTOPAY SUBSCRIPTIONS
// GET /v1/auto-pay-subscriptions/my-subscriptions
// ============================================================

const getMyAutoPaySubscriptions = catchAsync(async (req, res) => {
  const userId = req.user?._id || req.user?.id;

  const subscriptions =
    await autoPaySubscriptionService.getMyAutoPaySubscriptions(userId);

  return res.status(httpStatus.OK).send({
    success: true,
    message: 'AutoPay subscriptions fetched successfully',
    data: subscriptions,
  });
});

// ============================================================
// GET SINGLE AUTOPAY SUBSCRIPTION
// GET /v1/auto-pay-subscriptions/:subscriptionId
// ============================================================

const getAutoPaySubscription = catchAsync(async (req, res) => {
  const userId = req.user?._id || req.user?.id;

  const subscription =
    await autoPaySubscriptionService.getAutoPaySubscription(
      req.params.subscriptionId,
      userId
    );

  return res.status(httpStatus.OK).send({
    success: true,
    message: 'AutoPay subscription fetched successfully',
    data: subscription,
  });
});

// ============================================================
// CANCEL AUTOPAY SUBSCRIPTION
// POST /v1/auto-pay-subscriptions/:subscriptionId/cancel
// ============================================================

const cancelAutoPaySubscription = catchAsync(async (req, res) => {
  const userId = req.user?._id || req.user?.id;

  const cancelAtCycleEnd =
    req.body?.cancelAtCycleEnd !== false;

  const result = await autoPaySubscriptionService.cancelAutoPaySubscription(
    req.params.subscriptionId,
    userId,
    cancelAtCycleEnd
  );

  return res.status(httpStatus.OK).send({
    success: true,
    message: 'AutoPay subscription cancellation processed successfully',
    data: result,
  });
});

// ============================================================
// ADMIN: GET ALL AUTOPAY SUBSCRIPTIONS
// GET /v1/auto-pay-subscriptions
// ============================================================

const getAutoPaySubscriptions = catchAsync(async (req, res) => {
  const subscriptions =
    await autoPaySubscriptionService.getAutoPaySubscriptions(req.query);

  return res.status(httpStatus.OK).send({
    success: true,
    message: 'AutoPay subscriptions fetched successfully',
    data: subscriptions,
  });
});

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  createAutoPaySubscription,
  getMyAutoPaySubscriptions,
  getAutoPaySubscription,
  cancelAutoPaySubscription,
  getAutoPaySubscriptions,
};
