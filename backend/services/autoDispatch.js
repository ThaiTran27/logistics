// Chọn tài xế tự động theo thuật toán tham lam "chèn rẻ nhất":
// loại tài xế không đủ điều kiện, rồi chọn người mà chèn điểm mới vào tuyến đang có tốn thêm ít đường nhất.
// Quãng đường tính theo đường chim bay (đủ để so sánh giữa các tài xế, không gọi dịch vụ ngoài).
const { haversineMeters } = require('./routeOptimizer');
const { kyQuyDangBat } = require('./kyQuy');

// Mỗi tài xế đầy tải được cộng thêm ngần này km "phạt" để đơn không dồn hết cho một người.
const LOAD_PENALTY_KM = 3;
const APPOINTMENT_LEAD_MS = 60 * 60 * 1000;
const PICKUP_OVERDUE_MS = 120 * 60 * 1000;

const normalizeArea = (value) => String(value || '')
  .toLocaleLowerCase('vi')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .replace(/đ/g, 'd');

const point = (lat, lng) => {
  if (lat === null || lat === undefined || lat === '' || lng === null || lng === undefined || lng === '') return null;
  const value = { lat: Number(lat), lng: Number(lng) };
  return Number.isFinite(value.lat) && Number.isFinite(value.lng) ? value : null;
};

const km = (first, second) => haversineMeters(first, second) / 1000;

function insertionCostKm(start, stops, target) {
  const path = [start, ...stops];
  let best = km(path[path.length - 1], target);
  for (let index = 0; index < path.length - 1; index += 1) {
    const extra = km(path[index], target) + km(target, path[index + 1]) - km(path[index], path[index + 1]);
    best = Math.min(best, extra);
  }
  return Math.max(0, best);
}

function taskOf(order) {
  if (order.status === 'pending' && !order.pickup_shipper_id) return 'pickup';
  if (order.status === 'at_central_warehouse' && !order.delivery_shipper_id) return 'delivery';
  return null;
}

// Đơn hẹn giờ lấy chỉ được phân khi còn không quá 60 phút.
function isDue(order, taskType, now) {
  if (taskType !== 'pickup' || !order.pickup_appointment_at) return true;
  return new Date(order.pickup_appointment_at).getTime() - now <= APPOINTMENT_LEAD_MS;
}

function rejectionReason(driver, order, taskType) {
  if (driver.count >= driver.maxOrders) return 'đã đủ số đơn';
  if (driver.weight + Number(order.weight_kg || 0) > driver.maxPayloadKg) return 'quá tải trọng';
  const itemValue = Number(order.item_value || 0);
  if (driver.maxOrderValue > 0 && itemValue > driver.maxOrderValue) return 'giá trị hàng vượt hạn mức';
  if (taskType === 'delivery') {
    const collect = Number(order.cod_amount || 0)
      + (order.fee_payer === 'receiver' ? Number(order.shipping_fee || 0) : 0);
    if (kyQuyDangBat() && Math.max(itemValue, collect) > driver.availableDeposit) return 'không đủ ký quỹ';
  }
  const areas = String(driver.serviceAreas || '').split(',').map((area) => normalizeArea(area.trim())).filter(Boolean);
  const target = normalizeArea(taskType === 'pickup'
    ? `${order.shop_address || ''} ${order.shop_province || ''}`
    : `${order.receiver_address || ''} ${order.destination_province || ''}`);
  if (areas.length && !areas.some((area) => target.includes(area))) return 'ngoài khu vực phụ trách';
  return null;
}

function chooseDriver(order, taskType, drivers, warehouse) {
  const target = taskType === 'pickup'
    ? point(order.shop_lat, order.shop_lng)
    : point(order.receiver_lat, order.receiver_lng);
  if (!target) return { driver: null, reason: 'Đơn thiếu tọa độ.' };
  const role = taskType === 'pickup' ? 'pickup_driver' : 'delivery_driver';
  const candidates = drivers.filter((driver) => driver.role === role);
  if (!candidates.length) return { driver: null, reason: 'Không có tài xế nào đang hoạt động cho nhiệm vụ này.' };

  const rejected = {};
  let best = null;
  for (const driver of candidates) {
    const reason = rejectionReason(driver, order, taskType);
    if (reason) {
      rejected[reason] = (rejected[reason] || 0) + 1;
      continue;
    }
    const extraKm = insertionCostKm(driver.position || warehouse, driver.stops, target);
    const score = extraKm + LOAD_PENALTY_KM * (driver.count / Math.max(1, driver.maxOrders));
    if (!best || score < best.score) best = { driver, score, extraKm };
  }
  if (!best) {
    const detail = Object.entries(rejected).map(([reason, total]) => `${total} người ${reason}`).join(', ');
    return { driver: null, reason: `Không tài xế nào đủ điều kiện: ${detail}.` };
  }
  return {
    driver: best.driver,
    target,
    reason: `đi thêm khoảng ${best.extraKm.toFixed(1)} km, đang giữ ${best.driver.count}/${best.driver.maxOrders} đơn`
      + (best.driver.position ? '' : ', chưa có GPS nên tính từ kho')
  };
}

function isOverdue(order, taskType, now) {
  if (taskType !== 'pickup') return false;
  if (order.pickup_appointment_at) return new Date(order.pickup_appointment_at).getTime() < now;
  return now - new Date(order.created_at).getTime() > PICKUP_OVERDUE_MS;
}

module.exports = { chooseDriver, insertionCostKm, isDue, isOverdue, taskOf };
