
# Stage 1: Build the React application
FROM node:14.21.3-bullseye AS build

WORKDIR /app

# Install dependencies
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Copy source code and build for production
COPY . .
RUN npm run build


# Stage 2: Serve the application with Nginx
FROM nginx:stable-alpine

# Copy compiled React files
COPY --from=build /app/build /usr/share/nginx/html

# Copy our Nginx reverse proxy template
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template

EXPOSE 80
