'use strict';

// Chấm công đang TẮT: lương cơ bản và phụ cấp tính đủ tháng, không chia theo ngày công.
// Muốn tính lại theo ngày công, đặt biến môi trường PAYROLL_BY_ATTENDANCE=true cho backend.
function luongTheoChamCong() {
  return String(process.env.PAYROLL_BY_ATTENDANCE || '').trim().toLowerCase() === 'true';
}

module.exports = { luongTheoChamCong };
