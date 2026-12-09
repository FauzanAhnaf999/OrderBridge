FROM node:22-alpine AS build
WORKDIR /workspace
COPY package.json package-lock.json ./

RUN npm ci
COPY tsconfig.json ./
COPY workflow ./workflow
COPY adapters ./adapters
COPY integration ./integration
RUN npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev --omit=optional && npm cache clean --force
COPY --from=build --chown=node:node /workspace/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "dist/integration/pubsub-server.js"]
