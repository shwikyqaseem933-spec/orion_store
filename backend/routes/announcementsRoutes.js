const router = require('express').Router();
const ctrl = require('../controllers/announcementsController');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { createImageUpload } = require('../middleware/upload');

const uploadAnn = createImageUpload('announcements');

router.get('/', requireAuth, ctrl.listAnnouncements);
router.post('/', requireAuth, requireAdmin, uploadAnn.single('image'), ctrl.createAnnouncement);
router.put('/:id', requireAuth, requireAdmin, uploadAnn.single('image'), ctrl.updateAnnouncement);
router.delete('/:id', requireAuth, requireAdmin, ctrl.deleteAnnouncement);

module.exports = router;
