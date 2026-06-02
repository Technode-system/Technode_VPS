# Local Flow Meter Test Guide

This folder provides a local MQTT publisher for the Flow Meter contract.

Layout:

- `run_mqtt.sh` is the top-level runner.
- Python assets live in `test/flow/python/`.

## Contract used

- Connection topic: `/{id}/connection`
- Data topic: `/{id}/data`
- ID must be numeric only.
- Data payload is a keyed slave map under `data`, for example `data["1"]["Flow Rate"]`.

## 1) MQTT publisher flow

### Start app-side worker

From `next/`:

```bash
npm run flow:mqtt
```

For combined ingestion:

```bash
npm run mqtt:all
```

### Start local publisher

From repo root:

```bash
./test/flow/run_mqtt.sh
```

### Useful env overrides

```bash
FLOW_TEST_UNIT_ID=862360074067189 \
FLOW_TEST_BROKER_HOST=localhost \
FLOW_TEST_BROKER_PORT=1883 \
FLOW_TEST_INTERVAL_SECONDS=10 \
./test/flow/run_mqtt.sh
```

## Manual endpoint checks

While logged in as customer:

```bash
curl -s 'http://localhost:3000/api/customer/flow'
curl -s 'http://localhost:3000/api/customer/flow/862360074067189'
curl -s 'http://localhost:3000/api/customer/flow/862360074067189/dashboard?meterKey=1&range=24h'
curl -s 'http://localhost:3000/api/customer/flow/862360074067189/summary?range=7d&meterKey=1'
curl -s 'http://localhost:3000/api/customer/flow/862360074067189/current-hourly?meterKey=1'
curl -s 'http://localhost:3000/api/customer/flow/862360074067189/voltage-hourly?meterKey=2'
curl -s 'http://localhost:3000/api/customer/flow/862360074067189/energy-analytics?meterKey=2'
```

## What to validate in UI

- Admin docs page: `/admin/docs/flow-meter`
- Admin flow devices pages: `/admin/devices/flow`
- Customer flow tabs: `charts`, `logs`, `alert-settings`
- Customer devices page shows slave-device cards under each flow unit
- Online/offline reflects connection payload status
- Global sidebar Active Alerts shows open alerts from EMS and Flow
