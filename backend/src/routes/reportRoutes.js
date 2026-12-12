const express = require('express');
const { asyncHandler } = require('../utils/validation');
const { createReport, getAllReports } = require('../controllers/reportController');

const router = express.Router();

router.post('/', asyncHandler(createReport));
router.get('/', asyncHandler(getAllReports));

module.exports = router;
