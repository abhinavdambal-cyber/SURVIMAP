const express = require('express');
const { asyncHandler } = require('../utils/validation');
const { calculateSafeRoute, getBlockedRoads } = require('../controllers/routeController');

const router = express.Router();

router.get('/network', asyncHandler(getBlockedRoads));
router.post('/safe', asyncHandler(calculateSafeRoute));

module.exports = router;
