
const catchAsync = require('../utils/catchAsync');
const httpStatus = require('http-status');

const {
  verifyAutoPayWebhookSignature,
} = require('../services/autoPayWebhook.validation');

const {
  processAutoPayWebhook,
} = require('../services/autoPayWebhook.service');

/**
 * Razorpay AutoPay Webhook
 * POST /v1/auto-pay/webhook
 */
const handleAutoPayWebhook = catchAsync(async (req, res) => {
  // 1. Validate raw body
  if (!Buffer.isBuffer(req.rawBody) || !req.rawBody.length) {
    return res.status(httpStatus.BAD_REQUEST).send({
      success: false,
      message: 'Webhook raw body is missing',
    });
  }

  // 2. Verify Razorpay signature BEFORE parsing
  verifyAutoPayWebhookSignature(req.headers, req.rawBody);

  // 3. Parse JSON
  let payload;

  try {
    payload = JSON.parse(req.rawBody.toString('utf8'));
  } catch (error) {
    return res.status(httpStatus.BAD_REQUEST).send({
      success: false,
      message: 'Invalid webhook JSON payload',
    });
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    return res.status(httpStatus.BAD_REQUEST).send({
      success: false,
      message: 'Invalid webhook payload',
    });
  }

  // 4. Validate event
  const event = payload.event;

  if (typeof event !== 'string' || !event.trim()) {
    return res.status(httpStatus.BAD_REQUEST).send({
      success: false,
      message: 'Razorpay webhook event missing',
    });
  }

  // 5. Read Razorpay event ID
  const eventId = req.headers['x-razorpay-event-id'];

  // Event ID is used for event-level duplicate protection.
  // Do not silently invent an ID when Razorpay does not provide one.
  if (
    eventId !== undefined &&
    (typeof eventId !== 'string' || !eventId.trim())
  ) {
    return res.status(httpStatus.BAD_REQUEST).send({
      success: false,
      message: 'Invalid Razorpay webhook event ID',
    });
  }

  // 6. Process webhook
  // Any processing error propagates through catchAsync.
  // Razorpay can retry when it receives a failure response.
  const result = await processAutoPayWebhook(
    event.trim(),
    payload,
    eventId ? eventId.trim() : null
  );

  // 7. Acknowledge successful processing
  return res.status(httpStatus.OK).send({
    success: true,
    message: 'AutoPay webhook processed successfully',
    result,
  });
});

module.exports = {
  handleAutoPayWebhook,
};
