// Quét định kỳ các đơn chưa có tài xế và phân công qua đúng luồng phân công thủ công (assign).
const { chooseDriver, isDue, isOverdue, taskOf } = require('./autoDispatch');

const SETTING_KEY = 'AUTO_DISPATCH_ENABLED';
const GPS_FRESH_SECONDS = 15 * 60;

function createAutoDispatchRunner({ query, assign, warehouse }) {
  const state = { exceptions: [], recent: [], lastRunAt: null };
  let running = null;

  async function isEnabled() {
    const rows = await query('SELECT setting_value FROM system_settings WHERE setting_key = ?', [SETTING_KEY]);
    return rows[0]?.setting_value === '1';
  }

  async function setEnabled(enabled) {
    await query(
      `INSERT INTO system_settings (setting_key, setting_value) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [SETTING_KEY, enabled ? '1' : '0']
    );
    if (!enabled) state.exceptions = [];
  }

  async function loadDrivers() {
    const profiles = await query(
      `SELECT u.id, u.full_name, u.role,
         COALESCE(p.max_active_orders, 10) AS max_orders,
         COALESCE(p.max_payload_kg, 100) AS max_payload_kg,
         COALESCE(p.max_order_value, 0) AS max_order_value,
         COALESCE(p.service_areas, '') AS service_areas,
         GREATEST(0, COALESCE(w.balance, 0) - COALESCE(w.reserved_balance, 0)) AS available_deposit
       FROM users u
       LEFT JOIN driver_dispatch_profiles p ON p.driver_id = u.id
       LEFT JOIN driver_wallets w ON w.driver_id = u.id
       WHERE u.role IN ('pickup_driver','delivery_driver') AND u.status = 'active'`
    );
    const loads = await query(
      `SELECT IF(status IN ('picking','picked_up'), pickup_shipper_id, delivery_shipper_id) AS driver_id,
         COUNT(*) AS total, COALESCE(SUM(weight_kg), 0) AS weight
       FROM orders
       WHERE status IN ('picking','picked_up','at_central_warehouse','delivering')
       GROUP BY driver_id`
    );
    const stops = await query(
      `SELECT driver_id, lat, lng FROM driver_route_stops
       WHERE status = 'planned' ORDER BY driver_id, COALESCE(stop_sequence, stop_order)`
    );
    const positions = await query(
      `SELECT d.shipper_id, d.lat, d.lng, TIMESTAMPDIFF(SECOND, d.created_at, NOW()) AS age_seconds
       FROM driver_positions d
       INNER JOIN (SELECT shipper_id, MAX(created_at) AS latest FROM driver_positions GROUP BY shipper_id) l
         ON l.shipper_id = d.shipper_id AND l.latest = d.created_at`
    );
    return profiles.map((profile) => {
      const load = loads.find((row) => Number(row.driver_id) === Number(profile.id));
      const position = positions.find((row) => Number(row.shipper_id) === Number(profile.id));
      const fresh = position && Number(position.age_seconds) <= GPS_FRESH_SECONDS;
      return {
        id: Number(profile.id),
        name: profile.full_name,
        role: profile.role,
        maxOrders: Number(profile.max_orders),
        maxPayloadKg: Number(profile.max_payload_kg),
        maxOrderValue: Number(profile.max_order_value),
        availableDeposit: Number(profile.available_deposit),
        serviceAreas: profile.service_areas,
        count: Number(load?.total || 0),
        weight: Number(load?.weight || 0),
        position: fresh ? { lat: Number(position.lat), lng: Number(position.lng) } : null,
        gpsLost: Boolean(position) && !fresh,
        stops: stops.filter((row) => Number(row.driver_id) === Number(profile.id))
          .map((row) => ({ lat: Number(row.lat), lng: Number(row.lng) }))
      };
    });
  }

  async function sweep() {
    if (!await isEnabled()) {
      state.exceptions = [];
      return state;
    }
    const actors = await query(
      `SELECT id, role FROM users WHERE role IN ('fleet_manager','director') AND status = 'active'
       ORDER BY role = 'fleet_manager' DESC, id LIMIT 1`
    );
    if (!actors.length) throw new Error('Cần một tài khoản điều phối hoặc giám đốc đang hoạt động để ghi nhận phân công tự động.');
    const orders = await query(
      `SELECT * FROM orders
       WHERE (status = 'pending' AND pickup_shipper_id IS NULL)
          OR (status = 'at_central_warehouse' AND delivery_shipper_id IS NULL)
       ORDER BY created_at, id LIMIT 200`
    );
    const exceptions = [];
    let drivers = await loadDrivers();
    const now = Date.now();
    for (const order of orders) {
      const taskType = taskOf(order);
      if (!taskType || !isDue(order, taskType, now)) continue;
      const flag = (reason) => exceptions.push({
        type: 'order', order_id: order.id, tracking_code: order.tracking_code, task_type: taskType, reason
      });
      const choice = chooseDriver(order, taskType, drivers, warehouse);
      if (!choice.driver) {
        flag(isOverdue(order, taskType, now) ? `Quá hạn lấy hàng. ${choice.reason}` : choice.reason);
        continue;
      }
      const result = await assign({
        orderId: order.id,
        shipperId: choice.driver.id,
        taskType,
        actor: actors[0],
        note: `Tự động phân công cho ${choice.driver.name}: ${choice.reason}`
      });
      if (!result.success) {
        flag(result.message || 'Không phân công được.');
        continue;
      }
      state.recent = [{
        order_id: order.id, tracking_code: order.tracking_code, task_type: taskType,
        driver_name: choice.driver.name, reason: choice.reason, at: new Date().toISOString()
      }, ...state.recent].slice(0, 20);
      drivers = await loadDrivers();
    }
    for (const driver of drivers) {
      if (driver.gpsLost && driver.count > 0) {
        exceptions.push({ type: 'driver', driver_id: driver.id, reason: `${driver.name} đang giữ ${driver.count} đơn nhưng mất GPS quá 15 phút.` });
      }
    }
    state.exceptions = exceptions;
    state.lastRunAt = new Date().toISOString();
    return state;
  }

  // Chỉ một lượt quét tại một thời điểm để không phân trùng.
  function run() {
    if (!running) running = sweep().finally(() => { running = null; });
    return running;
  }

  async function snapshot() {
    return { enabled: await isEnabled(), ...state };
  }

  return { run, setEnabled, snapshot };
}

module.exports = { createAutoDispatchRunner };
