# Multi-stage build for Universal Workflow Engine
FROM node:20-alpine AS base

# Install dependencies needed for native modules
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    git

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY lerna.json ./
COPY tsconfig*.json ./

# Copy workspace packages
COPY packages/ ./packages/

# Install dependencies
RUN npm ci --only=production

# Development stage
FROM base AS development

# Install all dependencies including dev dependencies
RUN npm ci

# Copy source code
COPY . .

# Build the project
RUN npm run build

EXPOSE 3000 8080 9229

# Default command for development
CMD ["npm", "run", "dev"]

# Production stage
FROM base AS production

# Copy built application from development stage
COPY --from=development /app/dist ./dist
COPY --from=development /app/packages ./packages

# Set production environment
ENV NODE_ENV=production

EXPOSE 3000

# Start the application
CMD ["node", "dist/index.js"]

# Testing stage
FROM development AS testing

# Run tests
RUN npm run test

# Debugging stage with additional tools
FROM development AS debug

# Install debugging tools
RUN apk add --no-cache \
    curl \
    vim \
    htop

# Enable Node.js debugging
ENV NODE_OPTIONS="--inspect=0.0.0.0:9229"

EXPOSE 9229

CMD ["npm", "run", "dev"]