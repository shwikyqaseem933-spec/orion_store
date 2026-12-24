const router = require('express').Router();
const ctrl = require('../controllers/codesController');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { codeRedeemLimiter } = require('../middleware/rateLimiter');

router.post('/redeem', requireAuth, codeRedeemLimiter, ctrl.redeemCode);
router.post('/rebind', requireAuth, codeRedeemLimiter, ctrl.rebindCurrentDevice);
router.get('/my-membership', requireAuth, ctrl.getMyMembership);
router.get('/my-device-logs', requireAuth, ctrl.getMyDeviceLogs);

router.get('/', requireAuth, requireAdmin, ctrl.listCodes);
router.get('/device-logs', requireAuth, requireAdmin, ctrl.getAdminDeviceLogs);
router.post('/', requireAuth, requireAdmin, ctrl.createCodes);
router.post('/:id/revoke', requireAuth, requireAdmin, ctrl.revokeCode);
router.post('/:id/reissue', requireAuth, requireAdmin, ctrl.reissueCode);
router.post('/:id/reset-device', requireAuth, requireAdmin, ctrl.resetDeviceBinding);
router.delete('/:id', requireAuth, requireAdmin, ctrl.deleteCode);

module.exports = router;
