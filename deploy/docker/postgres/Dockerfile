# SPDX-License-Identifier: Apache-2.0

# Fathom's PostgreSQL image: the official image with the latest security fixes, without gosu, which is
# only needed to start as root, and with Fathom's first-time setup scripts, licence and notice. Built
# from the repository root; Dockerfile.dockerignore lists the only files it reads.

FROM postgres:19.0-alpine3.24@sha256:10a21b9b9a2c810d9624be139ccf1cb597b5a3c502f535185dacc46c321bbb61

# Changing the date makes the build fetch the latest security fixes instead of reusing a cached layer.
ARG SECURITY_FIXES_DATE=unset
RUN echo "Applying security fixes available on ${SECURITY_FIXES_DATE}" \
  && apk upgrade --no-cache \
  && rm /usr/local/bin/gosu

COPY deploy/docker/postgres/init/ /docker-entrypoint-initdb.d/
COPY LICENSE NOTICE /usr/share/doc/fathom/

USER postgres

# Checks the network listener, which only starts once first-time setup has finished.
HEALTHCHECK --interval=2s --timeout=3s --retries=30 \
  CMD ["pg_isready", "--host", "127.0.0.1", "--username", "postgres", "--dbname", "fathom"]
