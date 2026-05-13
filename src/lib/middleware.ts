/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Request, Response, NextFunction } from 'express';

/**
 * Central Logger
 */
export const logger = {
  error: (msg: string, meta?: any) => {
    console.error(`[ERROR] ${new Date().toISOString()} - ${msg}`, meta || '');
  },
  warn: (msg: string, meta?: any) => {
    console.warn(`[WARN] ${new Date().toISOString()} - ${msg}`, meta || '');
  },
  info: (msg: string, meta?: any) => {
    console.log(`[INFO] ${new Date().toISOString()} - ${msg}`, meta || '');
  }
};

/**
 * Express Error Middleware
 */
export const expressErrorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
  logger.error(err.message, { stack: err.stack, path: req.path });

  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.status || 500;
  res.status(statusCode).json({
    status: 'error',
    message: statusCode === 500 ? 'An unexpected error occurred' : err.message,
    code: err.code || 'SERVER_ERROR'
  });
};

/**
 * Request Timeout Middleware
 */
export const timeoutGuard = (seconds: number) => (req: Request, res: Response, next: NextFunction) => {
  res.setTimeout(seconds * 1000, () => {
    logger.warn('Request timed out', { path: req.path });
    if (!res.headersSent) {
      res.status(408).json({ status: 'error', message: 'Request Timeout' });
    }
  });
  next();
};

/**
 * Memory Monitoring Guard (Soft limit)
 */
export const memoryGuard = () => {
  const MAX_MEMORY = 512 * 1024 * 1024; // 512MB soft limit
  setInterval(() => {
    const used = process.memoryUsage().heapUsed;
    if (used > MAX_MEMORY) {
      logger.warn(`Memory usage critical: ${(used / 1024 / 1024).toFixed(2)} MB`);
      // In a real prod env, we might trigger a graceful restart or GC here
    }
  }, 30000);
};

/**
 * WebSocket Error Wrapper
 */
export const handleWsError = (ws: any, error: any, context: string) => {
  logger.error(`WebSocket Error [${context}]:`, error);
  if (ws.readyState === 1 /* OPEN */) {
    ws.send(JSON.stringify({
      status: 'error',
      message: 'A connection error occurred',
      context
    }));
  }
};
