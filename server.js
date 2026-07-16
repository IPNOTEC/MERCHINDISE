const { createServer } = require('http');
const next = require('next');
const { Server } = require('socket.io');

const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev });
const handle = app.getRequestHandler();

// Enhanced logging utility
const log = {
  info: (message, data = null) => {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] [INFO] ${message}`, data ? JSON.stringify(data, null, 2) : '');
  },
  error: (message, error = null) => {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] [ERROR] ${message}`);
    if (error) {
      console.error('Error details:', error);
      if (error.stack) {
        console.error('Stack trace:', error.stack);
      }
    }
  },
  warn: (message, data = null) => {
    const timestamp = new Date().toISOString();
    console.warn(`[${timestamp}] [WARN] ${message}`, data ? JSON.stringify(data, null, 2) : '');
  },
  debug: (message, data = null) => {
    if (dev) {
      const timestamp = new Date().toISOString();
      console.log(`[${timestamp}] [DEBUG] ${message}`, data ? JSON.stringify(data, null, 2) : '');
    }
  }
};

log.info('🚀 Starting server initialization...');
log.info('Environment:', { NODE_ENV: process.env.NODE_ENV, dev });

app.prepare()
  .then(() => {
    log.info('✅ Next.js app prepared successfully');
    
    // Message backup system is available via API endpoints
    // Use external cron job to trigger backups at 10:01 AM IST:
    // 1 10 * * * curl -X POST http://localhost:8010/api/backup-messages
    log.info('📅 Message backup system ready - use external cron job for scheduling');
    log.info('💡 Example cron job: 1 10 * * * curl -X POST http://localhost:8010/api/backup-messages');
    
  const server = createServer((req, res) => {
      // Request logging middleware
      const startTime = Date.now();
      const originalEnd = res.end;
      
      res.end = function(...args) {
        const duration = Date.now() - startTime;
        const statusCode = res.statusCode;
        const method = req.method;
        const url = req.url;
        
        // Log request details
        log.debug(`${method} ${url} - ${statusCode} (${duration}ms)`);
        
        // Log errors for API routes
        if (statusCode >= 400 && url?.startsWith('/api/')) {
          log.error(`API Error: ${method} ${url} returned ${statusCode}`, {
            method,
            url,
            statusCode,
            duration,
            userAgent: req.headers['user-agent'],
            ip: req.headers['x-forwarded-for'] || req.connection.remoteAddress
          });
        }
        
        originalEnd.apply(this, args);
      };
      
      try {
    handle(req, res);
      } catch (error) {
        log.error('Request handling error:', error);
        res.statusCode = 500;
        res.end('Internal Server Error');
      }
  });

    log.info('🔌 Initializing Socket.IO server...');
  const io = new Server(server, {
    path: '/api/socketio',
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    transports: ['websocket'],
  });

    // Socket.io connection logging
  io.on('connection', (socket) => {
      log.info('👤 New socket connection established', {
        socketId: socket.id,
        transport: socket.conn.transport.name,
        ip: socket.handshake.address
      });
      
    socket.on('join', ({ segment }) => {
        try {
      socket.join(`chat-${segment}`);
          log.debug(`User joined chat room: chat-${segment}`, {
            socketId: socket.id,
            segment
          });
        } catch (error) {
          log.error('Error joining chat room:', error);
        }
    });
      
    socket.on('leave', ({ segment }) => {
        try {
      socket.leave(`chat-${segment}`);
          log.debug(`User left chat room: chat-${segment}`, {
            socketId: socket.id,
            segment
          });
        } catch (error) {
          log.error('Error leaving chat room:', error);
        }
      });
      
      socket.on('disconnect', (reason) => {
        log.info('👋 Socket disconnected', {
          socketId: socket.id,
          reason
    });
  });

      socket.on('error', (error) => {
        log.error('Socket error:', error);
      });
    });

    // Enhanced global chat message emitter with logging
  global.emitChatMessage = (segment, message) => {
      try {
        const roomName = `chat-${segment}`;
        const clientsInRoom = io.sockets.adapter.rooms.get(roomName)?.size || 0;
        
        log.debug('📢 Emitting chat message', {
          segment,
          roomName,
          clientsInRoom,
          messageId: message._id || 'unknown'
        });
        
        io.to(roomName).emit('message', message);
        
        log.debug('✅ Chat message emitted successfully');
      } catch (error) {
        log.error('❌ Failed to emit chat message:', error);
      }
  };

  const PORT = process.env.PORT || 8010;
    
    server.listen(PORT, (err) => {
      if (err) {
        log.error('❌ Failed to start server:', err);
        process.exit(1);
      }
      
      log.info(`🎉 Server ready and listening on http://localhost:${PORT}`);
      log.info('📊 Server status:', {
        port: PORT,
        environment: process.env.NODE_ENV,
        development: dev,
        timestamp: new Date().toISOString()
      });
    });
    
    // Global error handlers
    server.on('error', (error) => {
      log.error('❌ Server error:', error);
    });
    
    process.on('uncaughtException', (error) => {
      log.error('🚨 Uncaught Exception:', error);
      process.exit(1);
    });
    
    process.on('unhandledRejection', (reason, promise) => {
      log.error('🚨 Unhandled Rejection at Promise:', { promise, reason });
    });
    
    // Graceful shutdown handler
    process.on('SIGTERM', () => {
      log.info('🛑 SIGTERM received, shutting down gracefully...');
      server.close(() => {
        log.info('✅ Server closed successfully');
        process.exit(0);
      });
    });
    
    process.on('SIGINT', () => {
      log.info('🛑 SIGINT received, shutting down gracefully...');
      server.close(() => {
        log.info('✅ Server closed successfully');
        process.exit(0);
      });
    });
    
  })
  .catch((error) => {
    log.error('❌ Failed to prepare Next.js app:', error);
    process.exit(1);
});
