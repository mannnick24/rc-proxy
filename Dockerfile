# There are ONBUILD triggers to copy, build and install under /install
FROM docker.eng.tcs.local/node-builder:latest AS build

# This stage is to extract the coverage results to the host and keep the final prod image clean
FROM scratch AS test-builder
COPY --from=build /app/coverage /test-results/jest/coverage

# Based around the standard pm2 container on alpine which is light weight base system for small image size.
FROM docker.eng.tcs.local/pm2-service-base:latest

# Copy of the build from node-builder
COPY --from=build /install/ /usr/local/

HEALTHCHECK CMD node /usr/local/lib/node_modules/RCProxy/build/healthcheck.js

# Finally link the /server.js file that pm2.json uses to our build version
RUN ln -s /usr/local/lib/node_modules/RCProxy/build/server.js /server.js

