const express = require('express');
const { asyncHandler } = require('../utils/validation');
const {
  getAllHazards,
  getHazardById,
  createHazard,
  updateHazard,
} = require('../controllers/hazardController');

const router = express.Router();

router.get('/', asyncHandler(getAllHazards));
router.get('/:id', asyncHandler(getHazardById));
router.post('/', asyncHandler(createHazard));
router.patch('/:id', asyncHandler(updateHazard));

module.exports = router;
