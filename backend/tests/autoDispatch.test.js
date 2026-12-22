import { afterEach, describe, expect, it } from 'vitest';
import { chooseDriver, insertionCostKm, isDue, taskOf } from '../services/autoDispatch';

const warehouse = { lat: 10.82, lng: 106.68 };
const driver = (overrides) => ({
  id: 1, name: 'A', role: 'pickup_driver', maxOrders: 10, maxPayloadKg: 100, maxOrderValue: 0,
  availableDeposit: 0, serviceAreas: '', count: 0, weight: 0, position: null, stops: [], ...overrides
});
const order = { status: 'pending', shop_lat: 10.85, shop_lng: 106.68, weight_kg: 5, shop_address: 'Gò Vấp' };

afterEach(() => { delete process.env.KY_QUY_ENABLED; });

describe('auto dispatch', () => {
  it('picks the driver whose route needs the smallest detour', () => {
    const choice = chooseDriver(order, 'pickup', [
      driver({ id: 1, position: { lat: 10.80, lng: 106.68 } }),
      driver({ id: 2, position: { lat: 10.84, lng: 106.68 } })
    ], warehouse);
    expect(choice.driver.id).toBe(2);
  });

  it('costs almost nothing when the new point is already on the way', () => {
    const cost = insertionCostKm({ lat: 10.80, lng: 106.68 }, [{ lat: 10.90, lng: 106.68 }], { lat: 10.85, lng: 106.68 });
    expect(cost).toBeLessThan(0.01);
  });

  it('explains why nobody is eligible', () => {
    const choice = chooseDriver(order, 'pickup', [
      driver({ count: 10 }), driver({ id: 2, serviceAreas: 'Thủ Đức' })
    ], warehouse);
    expect(choice.driver).toBeNull();
    expect(choice.reason).toContain('đã đủ số đơn');
    expect(choice.reason).toContain('ngoài khu vực');
  });

  it('does not block delivery for missing deposit while deposits are off', () => {
    const delivery = { receiver_lat: 10.85, receiver_lng: 106.68, cod_amount: 500000 };
    const choice = chooseDriver(delivery, 'delivery', [driver({ role: 'delivery_driver', availableDeposit: 100000 })], warehouse);
    expect(choice.driver).not.toBeNull();
  });

  it('requires enough deposit for cash on delivery when deposits are on', () => {
    process.env.KY_QUY_ENABLED = 'true';
    const delivery = { receiver_lat: 10.85, receiver_lng: 106.68, cod_amount: 500000 };
    const choice = chooseDriver(delivery, 'delivery', [driver({ role: 'delivery_driver', availableDeposit: 100000 })], warehouse);
    expect(choice.reason).toContain('ký quỹ');
  });

  it('waits until one hour before a pickup appointment', () => {
    const now = Date.parse('2026-12-04T08:00:00Z');
    expect(isDue({ pickup_appointment_at: '2026-12-04T10:00:00Z' }, 'pickup', now)).toBe(false);
    expect(isDue({ pickup_appointment_at: '2026-12-04T08:45:00Z' }, 'pickup', now)).toBe(true);
  });

  it('leaves returns and already assigned orders to people', () => {
    expect(taskOf({ status: 'return_pending' })).toBeNull();
    expect(taskOf({ status: 'pending', pickup_shipper_id: 3 })).toBeNull();
  });
});
