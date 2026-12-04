FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 DATA_DIR=/data
COPY --chown=node:node package.json ./
COPY --chown=node:node src/sources.js ./src/sources.js
COPY --chown=node:node scripts/dev-server.mjs scripts/source-admin.mjs ./scripts/
COPY --chown=node:node public/admin.html public/admin.js public/admin.css ./public/
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","scripts/dev-server.mjs"]
