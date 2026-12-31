import { Server } from 'socket.io';
import { env } from '../config/env.js';

let ioInstance = null;

export function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.clientOrigins,
      credentials: true,
      methods: ['GET', 'POST'],
    },
  });

  ioInstance.on('connection', (socket) => {
    console.info(`[socket] client connected: ${socket.id}`);

    socket.on('health:ping', (ack) => {
      const payload = {
        status: 'ok',
        timestamp: new Date().toISOString(),
      };
      if (typeof ack === 'function') {
        ack(payload);
      } else {
        socket.emit('health:pong', payload);
      }
    });

    socket.on('disconnect', (reason) => {
      console.info(`[socket] client disconnected: ${socket.id} (${reason})`);
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function getSocketStatus() {
  return {
    initialized: Boolean(ioInstance),
    connectedClients: ioInstance ? ioInstance.engine.clientsCount : 0,
  };
}
