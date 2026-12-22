'use strict';

// Ký quỹ tài xế đang TẮT: hệ thống không khóa tiền ký quỹ và không chặn giao đơn vì thiếu ký quỹ.
// Muốn bật lại, đặt biến môi trường KY_QUY_ENABLED=true cho backend.
function kyQuyDangBat() {
  return String(process.env.KY_QUY_ENABLED || '').trim().toLowerCase() === 'true';
}

module.exports = { kyQuyDangBat };
