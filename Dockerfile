FROM node:24-slim
WORKDIR /app
COPY server.mjs index.html app.js style.css ./
ENV NODE_ENV=production DATA_DIR=/data
EXPOSE 3000
VOLUME ["/data"]
CMD ["node", "server.mjs"]
