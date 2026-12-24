const router = require('express').Router();
const ctrl = require('../controllers/securityController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/challenge', ctrl.issueChallenge);
router.post('/challenge/verify', ctrl.verifyChallenge);

router.get('/status', requireAuth, requireAdmin, ctrl.getSecurityStatus);
router.put('/config', requireAuth, requireAdmin, ctrl.updateDdosConfig);
router.post('/ban', requireAuth, requireAdmin, ctrl.manualBanIp);
router.delete('/ban/:ip', requireAuth, requireAdmin, ctrl.manualUnbanIp);

module.exports = router;
