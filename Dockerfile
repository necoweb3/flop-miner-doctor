FROM node:22-alpine

WORKDIR /app

# Copy only the zero-dependency read-only stdio MCP server
COPY mcp/server.mjs /app/mcp/server.mjs
COPY package.json /app/package.json
COPY LICENSE /app/LICENSE

# Run strictly as unprivileged non-root user
USER node

ENV NODE_ENV=production
ENV FLOP_DOCTOR_API_BASE=https://flop-miner-doctor.vercel.app

ENTRYPOINT ["node", "/app/mcp/server.mjs"]
