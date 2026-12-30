#!/bin/sh
# The scans the checks on GitHub run, here, in Docker. Only the files the
# project keeps are scanned, never your .env. Run from the project folder:
#   sh scripts/scan.sh            the files
#   sh scripts/scan.sh image      also the production image (build it first:
#                                 docker compose -f compose.e2e.yaml build app)
set -eu
TRIVY=aquasec/trivy@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36
GITLEAKS=zricethezav/gitleaks@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f
SEMGREP=semgrep/semgrep@sha256:2408c330d17e5454690bb878ecbe48161ca20dca131c763128f0dc4b01e27d40

kept=$(mktemp -d)
trap 'rm -rf "$kept"' EXIT
git checkout-index -a --prefix="$kept/"

echo "Secrets written into a file"
docker run --rm -v "$kept:/src:ro" "$GITLEAKS" dir /src --redact --no-banner
echo "Risky code"
docker run --rm -v "$kept:/src:ro" "$SEMGREP" semgrep scan --metrics=off --error --quiet \
  --config p/typescript --config p/nodejs --config p/security-audit --config p/react --config p/dockerfile /src
echo "Dockerfile settings"
docker run --rm -v "$kept:/src:ro" "$TRIVY" config --quiet --exit-code 1 /src
if [ "${1:-}" = image ]; then
  echo "Known security holes in the production image"
  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
    -v "$kept/.trivyignore.yaml:/known.yaml:ro" "$TRIVY" \
    image --ignorefile /known.yaml --quiet --table-mode detailed --scanners vuln,secret --severity HIGH,CRITICAL --exit-code 1 couched:e2e
fi
