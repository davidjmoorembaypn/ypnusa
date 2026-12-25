# syntax=docker/dockerfile:1
# Private TEST copy of ypnus.com for a home computer. Not used by the live site. See README.md.
# It takes the newest published build (the one the live server installs), so nothing is compiled here.
FROM node:22-slim
WORKDIR /app
ARG RELEASE=latest/download
ADD https://github.com/davidjmoorembaypn/ypnusa/releases/${RELEASE}/app-build.tar.gz /tmp/dl/app-build.tar.gz
ADD https://github.com/davidjmoorembaypn/ypnusa/releases/${RELEASE}/app-build.tar.gz.sha256 /tmp/dl/app-build.tar.gz.sha256
RUN cd /tmp/dl && sha256sum -c app-build.tar.gz.sha256 && tar -xzf app-build.tar.gz -C /app --strip-components=1 && rm -rf /tmp/dl
COPY make-safe.mjs start-app.mjs gateway.mjs sample-data.mjs /test/
RUN node /test/make-safe.mjs /app && mkdir -p /data && chown node:node /data
USER node
CMD ["node", "/test/start-app.mjs"]
