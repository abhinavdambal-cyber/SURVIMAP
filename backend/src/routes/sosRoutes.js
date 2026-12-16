const express = require('express');
const { asyncHandler } = require('../utils/validation');
const {
  createSosRequest,
  getAllSosRequests,
  updateSosStatus,
  getEmergencyContacts,
} = require('../controllers/sosController');

const router = express.Router();

router.post('/', asyncHandler(createSosRequest));
router.get('/', asyncHandler(getAllSosRequests));
router.patch('/:id', asyncHandler(updateSosStatus));
router.get('/contacts', asyncHandler(getEmergencyContacts));

module.exports = router;
