const router = require('express').Router();
const ctrl = require('../controllers/reviewsController');
const { requireAuth } = require('../middleware/auth');

router.get('/:appId', requireAuth, ctrl.listAppReviews);
router.post('/:appId', requireAuth, ctrl.upsertReview);
router.delete('/:id', requireAuth, ctrl.deleteReview);

module.exports = router;
