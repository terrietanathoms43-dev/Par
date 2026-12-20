FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir -p /app/.wrangler/state && chown -R node:node /app
USER node
COPY --chown=node:node package.json package-lock.json .npmrc ./
RUN npm ci
COPY --chown=node:node . .
RUN npm run build
ENV PARCELIQ_BIND=0.0.0.0
EXPOSE 8787
CMD ["node", "scripts/local-server.mjs"]
