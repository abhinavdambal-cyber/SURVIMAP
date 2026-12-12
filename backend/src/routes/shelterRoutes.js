const express = require('express');
const { asyncHandler } = require('../utils/validation');
const {
  getAllShelters,
  getShelterById,
  createShelter,
  updateShelter,
} = require('../controllers/shelterController');

const router = express.Router();

router.get('/', asyncHandler(getAllShelters));
router.get('/:id', asyncHandler(getShelterById));
router.post('/', asyncHandler(createShelter));
router.patch('/:id', asyncHandler(updateShelter));

module.exports = router;
