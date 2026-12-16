const express = require('express');

const autoPayWebhookController = require('../../controllers/autoPayWebhook.controller');

const router = express.Router();

// Razorpay webhook - no auth middleware
router.post('/', autoPayWebhookController.handleAutoPayWebhook);

module.exports = router;