FROM node:22-alpine AS development
ENV HUSKY=0
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000
COPY . .
EXPOSE 8000
CMD ["npm", "run", "dev"]

FROM node:22-alpine AS build
ENV HUSKY=0
ARG PUBLIC_APP_URL=""
ENV PUBLIC_APP_URL=$PUBLIC_APP_URL
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000
COPY . .
RUN npx max setup
RUN npm run build

FROM nginx:1.27-alpine AS production
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=5s --retries=5 CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
