const router = require('express').Router();
const ctrl = require('../controllers/downloadsController');
const { requireAuth } = require('../middleware/auth');

router.post('/request/:appId', requireAuth, ctrl.requestDownload);
router.get('/stream/:ticket', ctrl.streamDownload);
router.get('/redirect/:ticket', ctrl.redirectDownload);
router.get('/my', requireAuth, ctrl.myDownloads);

module.exports = router;
