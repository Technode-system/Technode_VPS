# Local MQTT Test Runners

This folder contains local publishers for both device stacks:

- `test/ems` for EMS payloads
- `test/flow` for Flow Meter payloads

Both use the same MQTT topic contract:

- Connection topic: `/{id}/connection`
- Data topic: `/{id}/data`
- `ID` must be numeric only.

## EMS publisher

```bash
./test/ems/run_mqtt.sh
```

Common overrides:

```bash
EMS_TEST_UNIT_ID=862360079818097 \
EMS_TEST_BROKER_HOST=localhost \
EMS_TEST_BROKER_PORT=1883 \
EMS_TEST_INTERVAL_SECONDS=10 \
./test/ems/run_mqtt.sh
```

## Flow Meter publisher

```bash
./test/flow/run_mqtt.sh
```

Common overrides:

```bash
FLOW_TEST_UNIT_ID=862360074067189 \
FLOW_TEST_BROKER_HOST=localhost \
FLOW_TEST_BROKER_PORT=1883 \
FLOW_TEST_INTERVAL_SECONDS=10 \
./test/flow/run_mqtt.sh
```

## Start app-side workers

From `next/`:

```bash
npm run ems:mqtt
npm run flow:mqtt
npm run mqtt:all
```

## Full stack runners

From `development/`:

```bash
./run.sh ems
./run.sh flow
./run.sh both
```

Production-mode helper:

```bash
./run-prod.sh ems
./run-prod.sh flow
./run-prod.sh both
```
