const router = require('express').Router();
const ctrl = require('../controllers/appsController');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { createImageUpload } = require('../middleware/upload');

const uploadIcon = createImageUpload('icons');

router.get('/', requireAuth, ctrl.listApps);
router.get('/:id', requireAuth, ctrl.getAppById);
router.post('/', requireAuth, requireAdmin, uploadIcon.single('icon'), ctrl.createApp);
router.put('/:id', requireAuth, requireAdmin, uploadIcon.single('icon'), ctrl.updateApp);
router.delete('/:id', requireAuth, requireAdmin, ctrl.deleteApp);

module.exports = router;
