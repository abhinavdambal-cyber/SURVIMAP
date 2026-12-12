const express = require('express');
const { asyncHandler } = require('../utils/validation');
const {
  createSosRequest,
  getAllSosRequests,
  getEmergencyContacts,
} = require('../controllers/sosController');

const router = express.Router();

router.post('/', asyncHandler(createSosRequest));
router.get('/', asyncHandler(getAllSosRequests));
router.get('/contacts', asyncHandler(getEmergencyContacts));

module.exports = router;
