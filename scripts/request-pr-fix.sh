#!/usr/bin/env bash
set -euo pipefail

echo '::error::PR-comment handoff is disabled because it cannot enforce the reviewed SHA when the request is consumed.'
exit 1
