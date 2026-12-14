# SPDX-License-Identifier: Apache-2.0

# Fathom's PostgreSQL image: the official image with the latest security fixes, without gosu, which is
# only needed to start as root, and with Fathom's first-time setup scripts, licence and notice. Built
# from the repository root; Dockerfile.dockerignore lists the only files it reads.

FROM postgres:19.0-alpine3.24@sha256:49d9f0e13889c07cc04f112a627f3a8804eaf61a01048f646de94e54eca54a04

# Changing the date makes the build fetch the latest security fixes instead of reusing a cached layer.
ARG SECURITY_FIXES_DATE=unset
RUN echo "Applying security fixes available on ${SECURITY_FIXES_DATE}" \
  && apk upgrade --no-cache \
  && rm /usr/local/bin/gosu

COPY deploy/docker/postgres/init/ /docker-entrypoint-initdb.d/
COPY LICENSE NOTICE /usr/share/doc/fathom/

USER postgres

# Checks the network listener, which only starts once first-time setup has finished. Connects as the
# application's role: the superuser is refused over the network (init/20-fathom-network-access.sh),
# which logs an error, while a connection closed at the password request logs nothing.
HEALTHCHECK --interval=2s --timeout=3s --retries=30 \
  CMD ["pg_isready", "--host", "127.0.0.1", "--username", "fathom_app", "--dbname", "fathom"]
