const router = require('express').Router();
const ctrl = require('../controllers/notificationsController');
const { requireAuth } = require('../middleware/auth');

router.get('/', requireAuth, ctrl.listMyNotifications);
router.post('/read-all', requireAuth, ctrl.markAllRead);

module.exports = router;
