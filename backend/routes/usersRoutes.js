const router = require('express').Router();
const ctrl = require('../controllers/usersController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/', requireAuth, requireAdmin, ctrl.listUsers);
router.put('/:id/ban', requireAuth, requireAdmin, ctrl.toggleBan);
router.put('/:id/permissions', requireAuth, requireAdmin, ctrl.updatePermissions);
router.post('/:id/reset-device', requireAuth, requireAdmin, ctrl.resetUserDevice);

module.exports = router;
