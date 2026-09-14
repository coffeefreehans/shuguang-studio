# ---- 构建阶段 ----
FROM node:22-alpine AS build
WORKDIR /app
# C 端上线构建时传 --build-arg VITE_DEPLOYMENT_MODE=cloud（或 compose 环境变量）
ARG VITE_DEPLOYMENT_MODE=community
ARG VITE_USER_PROVIDED_AI_KEY=true
ENV VITE_DEPLOYMENT_MODE=$VITE_DEPLOYMENT_MODE \
    VITE_USER_PROVIDED_AI_KEY=$VITE_USER_PROVIDED_AI_KEY
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---- 运行阶段 ----
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    REDNOTE_PORT=8787 \
    XHS_BROWSER_PATH=/usr/bin/chromium \
    XHS_PROFILE_PATH=/data/xhs-profile \
    XHS_HEADLESS=false
RUN sed -i 's/deb.debian.org/mirrors.ustc.edu.cn/g' /etc/apt/sources.list.d/debian.sources \
    && echo 'Acquire::Retries "5";' > /etc/apt/apt.conf.d/80-retries \
    && apt-get update \
    && apt-get install -y --no-install-recommends \
      ca-certificates \
      chromium \
      fonts-liberation \
      fonts-noto-cjk \
      xauth \
      xvfb \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
EXPOSE 8787
CMD ["xvfb-run", "-a", "node", "dist-server/server.js"]
