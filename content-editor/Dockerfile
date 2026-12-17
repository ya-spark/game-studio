# The content editor (activemindcraft.com/editor). Build it with content_cli (the compiled checker) placed next
# to this file; the deploy-editor workflow builds that file with Dart and ships both:
#   docker build -t amc-editor content-editor/
# Node 22 and the standard library only: there is no npm install step.
FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends git python3 python3-yaml \
 && rm -rf /var/lib/apt/lists/*

# A non-root user. compose runs the container as the owner of /etc/amc/auth on the VPS (so it can read the
# secret files), so the state folders are open to any user; only this container uses them.
RUN groupadd --system --gid 10001 amc \
 && useradd --system --uid 10001 --gid amc --home-dir /var/lib/amc --shell /usr/sbin/nologin amc \
 && install -d -m 1777 /var/lib/amc /var/log/amc

WORKDIR /app
COPY server.js ./
COPY lib ./lib
COPY web ./web
COPY content_cli /opt/amc/content_cli
RUN chmod 0755 /opt/amc/content_cli

ENV AMC_LISTEN=0.0.0.0:7100 \
    AMC_REPO_DIR=/var/lib/amc/repo \
    AMC_TMP=/var/lib/amc/tmp \
    AMC_AUTH_FILE=/etc/amc/auth \
    AMC_CHECKER=/opt/amc/content_cli \
    AMC_LOG=/var/log/amc/edits.log \
    AMC_ORIGIN=https://activemindcraft.com

USER amc
EXPOSE 7100
CMD ["node", "server.js", "serve"]
