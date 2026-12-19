FROM node:24-slim

WORKDIR /app

# Copy server manifests & install dependencies including tsx runtime even when builder sets NODE_ENV=production
COPY server/package.json server/package-lock.json ./server/
RUN npm --prefix server ci --include=dev || npm --prefix server install --include=dev

# Copy server source & verified BSC Testnet Chain 97 deployment manifests
COPY server/src ./server/src
COPY server/tsconfig.json ./server/tsconfig.json
COPY contracts/deployments ./contracts/deployments
RUN mkdir -p /app/server/data

ENV NODE_ENV=production
ENV PORT=4020
EXPOSE 4020

HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
  CMD node -e "const p=process.env.PORT||4020;fetch('http://127.0.0.1:'+p+'/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npx", "--prefix", "server", "tsx", "server/src/index.ts"]
