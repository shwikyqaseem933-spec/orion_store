const router = require('express').Router();
const ctrl = require('../controllers/categoriesController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/', requireAuth, ctrl.listCategories);
router.post('/', requireAuth, requireAdmin, ctrl.createCategory);
router.delete('/:id', requireAuth, requireAdmin, ctrl.deleteCategory);

module.exports = router;
