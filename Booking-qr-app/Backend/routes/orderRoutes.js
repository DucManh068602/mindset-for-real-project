const express = require('express');
const router = express.Router();
const { verifyUser } = require('../middlewares/authMiddleware');
const { createOrder, joinOrderByCode, getMyOrders } = require('../controllers/orderController');
const { scanCourtQR } = require('../controllers/scanController');

router.post('/', verifyUser, createOrder);
router.post('/join', verifyUser, joinOrderByCode);
router.get('/my-orders', verifyUser, getMyOrders);
router.post('/check-in', scanCourtQR);

module.exports = router;