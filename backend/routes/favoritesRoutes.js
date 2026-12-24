const router = require('express').Router();
const ctrl = require('../controllers/favoritesController');
const { requireAuth } = require('../middleware/auth');

router.get('/', requireAuth, ctrl.listFavorites);
router.post('/:appId', requireAuth, ctrl.toggleFavorite);

module.exports = router;
