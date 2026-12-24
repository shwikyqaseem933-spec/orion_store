const router = require('express').Router();
const ctrl = require('../controllers/settingsController');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { createImageUpload } = require('../middleware/upload');

const uploadBranding = createImageUpload('branding');

router.get('/public', ctrl.getPublicSettings);
router.get('/overview', requireAuth, requireAdmin, ctrl.getAdminOverview);
router.get('/admin', requireAuth, requireAdmin, ctrl.getAdminSettings);
router.put('/branding', requireAuth, requireAdmin, uploadBranding.single('logo'), ctrl.updateBranding);
router.put('/:section', requireAuth, requireAdmin, ctrl.updateSettingsSection);

module.exports = router;
