#!/usr/bin/env python3

import json
import os
import random
import signal
import sys
import time
from datetime import datetime, timezone

import paho.mqtt.client as mqtt

BROKER_HOST = os.getenv("FLOW_TEST_BROKER_HOST", "localhost")
BROKER_PORT = int(os.getenv("FLOW_TEST_BROKER_PORT", "1883"))
UNIT_ID = os.getenv("FLOW_TEST_UNIT_ID", "862360074067189")
CONNECTION_TOPIC = os.getenv("FLOW_TEST_CONNECTION_TOPIC", f"/{UNIT_ID}/connection")
DATA_TOPIC = os.getenv("FLOW_TEST_DATA_TOPIC", f"/{UNIT_ID}/data")
PUBLISH_INTERVAL_SECONDS = int(os.getenv("FLOW_TEST_INTERVAL_SECONDS", "10"))
MAX_MESSAGES = int(os.getenv("FLOW_TEST_MAX_MESSAGES", "0"))


def must_be_numeric_unit_id(unit_id: str) -> None:
    if not unit_id.isdigit():
        print(f"[flow-test] invalid UNIT_ID={unit_id}. must be numeric only", file=sys.stderr)
        raise SystemExit(1)


def now_epoch_seconds_str() -> str:
    return str(int(datetime.now(timezone.utc).timestamp()))


def now_local_dt() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def build_connection_payload(status: str) -> dict:
    return {
        "ID": UNIT_ID,
        "MODEL": "FLOW METER",
        "Status": status,
        "Signal": random.randint(45, 85),
        "Location": "PUMP STATION",
        "TS": now_epoch_seconds_str(),
        "DT": now_local_dt(),
    }


def build_data_payload() -> dict:
    return {
        "ID": UNIT_ID,
        "Status": "Online",
        "Signal": random.randint(45, 85),
        "Location": "PUMP STATION",
        "data": {
            "1": {
                "name": "FLOW-METER-1",
                "Flow Rate": round(random.uniform(95.0, 110.0), 2),
                "Totalize": round(13000 + random.uniform(0, 1200), 2),
            },
            "2": {
                "name": "FLOW-METER-2",
                "Flow Rate": round(random.uniform(90.0, 105.0), 2),
                "Totalize": round(12500 + random.uniform(0, 1200), 2),
            },
        },
        "TS": now_epoch_seconds_str(),
        "DT": now_local_dt(),
    }


def main() -> int:
    must_be_numeric_unit_id(UNIT_ID)

    client_id = f"technode-flow-test-{random.randint(1000, 9999)}"
    callback_api_version = getattr(
        getattr(mqtt, "CallbackAPIVersion", object), "VERSION2", None
    )
    client_kwargs = {
        "client_id": client_id,
        "protocol": mqtt.MQTTv311,
    }
    if callback_api_version is not None:
        client_kwargs["callback_api_version"] = callback_api_version

    client = mqtt.Client(**client_kwargs)
    client.will_set(
        CONNECTION_TOPIC,
        payload=json.dumps(build_connection_payload("Offline")),
        qos=1,
        retain=True,
    )

    def on_connect(_client, _userdata, _flags, reason_code, _properties=None):
        if reason_code == 0:
            print(f"[flow-test] connected to {BROKER_HOST}:{BROKER_PORT} as {client_id}")
            result = client.publish(
                CONNECTION_TOPIC,
                json.dumps(build_connection_payload("Online")),
                qos=1,
                retain=True,
            )
            if result.rc != mqtt.MQTT_ERR_SUCCESS:
                print(f"[flow-test] initial connection publish failed: {result.rc}", file=sys.stderr)
            print(
                f"[flow-test] publishing connection to {CONNECTION_TOPIC} and data to {DATA_TOPIC} every {PUBLISH_INTERVAL_SECONDS}s"
            )
        else:
            print(f"[flow-test] mqtt connection failed: {reason_code}", file=sys.stderr)

    def on_disconnect(_client, _userdata, reason_code, _properties=None):
        print(f"[flow-test] disconnected: {reason_code}")

    client.on_connect = on_connect
    client.on_disconnect = on_disconnect

    def shutdown(_signum=None, _frame=None):
        try:
            offline_result = client.publish(
                CONNECTION_TOPIC,
                json.dumps(build_connection_payload("Offline")),
                qos=1,
                retain=True,
            )
            offline_result.wait_for_publish()
            client.loop_stop()
            client.disconnect()
        finally:
            sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    client.connect(BROKER_HOST, BROKER_PORT, keepalive=60)
    client.loop_start()

    published_count = 0
    while True:
        status_result = client.publish(
            CONNECTION_TOPIC,
            json.dumps(build_connection_payload("Online")),
            qos=1,
            retain=True,
        )
        status_result.wait_for_publish()

        data_payload = build_data_payload()
        data_result = client.publish(DATA_TOPIC, json.dumps(data_payload), qos=1, retain=False)
        data_result.wait_for_publish()

        if data_result.rc == mqtt.MQTT_ERR_SUCCESS:
            print(
                f"[flow-test] published {data_payload['ID']} with slaves={', '.join(sorted(data_payload['data'].keys()))} at {data_payload['DT']}"
            )
        else:
            print(f"[flow-test] publish failed: {data_result.rc}", file=sys.stderr)

        published_count += 1
        if MAX_MESSAGES > 0 and published_count >= MAX_MESSAGES:
            shutdown()

        time.sleep(PUBLISH_INTERVAL_SECONDS)


if __name__ == "__main__":
    raise SystemExit(main())
