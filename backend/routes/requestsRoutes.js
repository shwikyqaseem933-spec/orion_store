const router = require('express').Router();
const ctrl = require('../controllers/requestsController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/my', requireAuth, ctrl.listMyRequests);
router.post('/', requireAuth, ctrl.createRequest);

router.get('/', requireAuth, requireAdmin, ctrl.listAllRequests);
router.put('/:id', requireAuth, requireAdmin, ctrl.replyRequest);
router.delete('/:id', requireAuth, requireAdmin, ctrl.deleteRequest);

module.exports = router;
