// backend/routes/assistant.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const assistantController = require('../controllers/assistantController');

router.get('/welcome', authMiddleware, assistantController.getWelcome);
router.post('/ask', authMiddleware, assistantController.askAssistant);

module.exports = router;
