// backend/routes/wallets.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const walletController = require('../controllers/walletController');

// Student wallet provider capabilities & current beneficiary status
router.get('/providers', authMiddleware, walletController.getProviders);
router.get('/me', authMiddleware, walletController.getMyWallets);

// Real OAuth2 / Provider-Authorized Wallet Linking Flow
router.post('/link/start', authMiddleware, walletController.startWalletLinking);
router.post('/link/callback', authMiddleware, walletController.completeWalletLinking);
router.post('/link/cancel', authMiddleware, walletController.cancelWalletLinking);

// Secure Alternative Fallback (always sets verificationStatus: 'pending')
router.post('/fallback/submit', authMiddleware, walletController.submitFallbackBeneficiary);

// Student Wallet Unlink / Change Request (enforces active-payout staff-approval lock)
router.post('/:walletId/unlink', authMiddleware, walletController.unlinkMyWallet);

// Staff / Treasury-Only Scholarship Payout Operations
router.post('/payouts/initiate', authMiddleware, walletController.initiatePayout);
router.post('/payouts/:txRef/process', authMiddleware, walletController.processPayout);
router.post('/payouts/:txRef/reconcile', authMiddleware, walletController.reconcilePayout);

// Signed Provider Webhook Callback (HMAC-SHA256 verified)
router.post('/webhooks/:provider', walletController.handleProviderWebhook);

module.exports = router;
