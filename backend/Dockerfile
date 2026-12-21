# Bezpečně se Samem — backend (1.20.0)
# Testy se kopírují všechny (test-*.mjs), ať obraz nikdy
# neobsahuje jen část testovací sady.
# Node 22.5+ (node:sqlite), žádná nativní závislost.
# Běží v Dockeru ve stejné síti jako Caddy a web — Caddy ho vidí
# jménem zachranar-api (viz DEPLOY.md). Port 3001 není ven.
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.mjs test-*.mjs verze-sluzeb.json ./
COPY server ./server
COPY scripts ./scripts
ENV NODE_ENV=production PORT=3001 HOST=0.0.0.0 DATA_DIR=/data
VOLUME /data
EXPOSE 3001
CMD ["node", "server.mjs"]
