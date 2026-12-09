#!/bin/sh
# Runs a throwaway PostGIS server for tests/postgis/verify-postgis.mjs.
#   [POSTGIS_IMAGE=postgis/postgis@sha256:<digest>] docker-run.sh start <nonce>   starts the server, waits until it takes queries
#   docker-run.sh psql <nonce>      runs the SQL on stdin in one read-only psql session: unaligned, tuples only, '|' between columns
#   docker-run.sh load <nonce>      the same, but writable: loads the world
#   docker-run.sh stop <nonce>      removes the container
#   docker-run.sh --version         prints the image it uses, then the PostgreSQL and PostGIS versions
# The server has no network and lives only as long as the verify run; stop (or a failed start) removes it by name.
POSTGIS_IMAGE=${POSTGIS_IMAGE:-postgis/postgis@sha256:01a6a70e41e6c4467c8f55f6063555ed72db2d6662cd0d571040d42eadaeb6f6}
case $POSTGIS_IMAGE in
  *@sha256:*) ;;
  *) echo "set POSTGIS_IMAGE to a postgis image pinned by @sha256 digest" >&2; exit 2 ;;
esac

PSQL='psql -X -q -At -F| -v ON_ERROR_STOP=1 -h 127.0.0.1 -U postgres -d postgres'

start() {
  name="pq-$1"
  docker run -d --rm --name "$name" --network none --pids-limit 512 --memory 1g --cpus 2 \
    -e POSTGRES_HOST_AUTH_METHOD=trust "$POSTGIS_IMAGE" >/dev/null || exit 2
  # the image's first start runs its init scripts on a socket-only server, so wait for TCP and for PostGIS
  i=0
  until docker exec "$name" $PSQL -c 'SELECT PostGIS_Version();' >/dev/null 2>&1; do
    i=$((i + 1))
    if [ $i -gt 90 ]; then echo "PostGIS did not start in 90 s" >&2; docker rm -f "$name" >/dev/null 2>&1; exit 2; fi
    sleep 1
  done
}

case ${1:-} in
  --version)
    nonce=version$$
    echo "image: $POSTGIS_IMAGE"
    start "$nonce"
    docker exec "pq-$nonce" $PSQL -c 'SELECT version();' -c 'SELECT PostGIS_Lib_Version();'
    docker rm -f "pq-$nonce" >/dev/null 2>&1 ;;
  start|psql|load|stop)
    case ${2:-} in *[!A-Za-z0-9]*|"") echo "nonce must be alphanumeric" >&2; exit 2 ;; esac
    case $1 in
      start) start "$2" ;;
      # read-only, so a DELETE or DROP among the queries cannot change the world the other queries read
      psql) exec docker exec -i -e PGOPTIONS='-c default_transaction_read_only=on' "pq-$2" $PSQL -f - ;;
      load) exec docker exec -i "pq-$2" $PSQL -f - ;;
      stop) docker rm -f "pq-$2" >/dev/null 2>&1 ;;
    esac ;;
  *) echo "usage: docker-run.sh start|psql|load|stop <nonce> | --version" >&2; exit 2 ;;
esac
