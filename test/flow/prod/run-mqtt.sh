#!/usr/bin/env bash

set -euo pipefail

BASE_RUNNER="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/run_mqtt.sh"

if [[ ! -x "${BASE_RUNNER}" ]]; then
  echo "[flow:prod] base runner not found or not executable: ${BASE_RUNNER}" >&2
  exit 1
fi

export FLOW_TEST_BROKER_HOST="${FLOW_TEST_BROKER_HOST:-195.35.22.74}"
export FLOW_TEST_BROKER_PORT="${FLOW_TEST_BROKER_PORT:-1883}"

exec "${BASE_RUNNER}"
