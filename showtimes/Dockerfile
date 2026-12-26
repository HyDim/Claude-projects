FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json server.js ./
COPY src ./src
COPY public ./public
RUN mkdir data && chown node data
USER node
ENV HOST=0.0.0.0 NODE_ENV=production
EXPOSE 4400
VOLUME /app/data
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
