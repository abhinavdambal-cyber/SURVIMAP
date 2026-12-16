const express = require('express');
const { asyncHandler } = require('../utils/validation');
const { getDashboardSummary } = require('../controllers/analyticsController');

const router = express.Router();

router.get('/summary', asyncHandler(getDashboardSummary));

module.exports = router;
