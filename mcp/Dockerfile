FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY server.js ./
USER node
ENV BHARATBOX_SESSION_FILE=/run/secrets/bharatbox
ENTRYPOINT ["node","server.js"]
