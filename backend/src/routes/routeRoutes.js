const express = require('express');
const { asyncHandler } = require('../utils/validation');
const { calculateSafeRoute } = require('../controllers/routeController');

const router = express.Router();

router.post('/safe', asyncHandler(calculateSafeRoute));

module.exports = router;
