const express = require('express');
const { asyncHandler } = require('../utils/validation');
const { createReport, getAllReports, verifyReport } = require('../controllers/reportController');

const router = express.Router();

router.post('/', asyncHandler(createReport));
router.get('/', asyncHandler(getAllReports));
router.patch('/:id/verify', asyncHandler(verifyReport));

module.exports = router;
