const silent = process.env.NODE_ENV === 'test';

function write(level, message, meta) {
  if (silent && level !== 'error') return;
  const entry = { level, time: new Date().toISOString(), message, ...(meta ? { meta } : {}) };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  info: (message, meta) => write('info', message, meta),
  warn: (message, meta) => write('warn', message, meta),
  error: (message, meta) => write('error', message, meta),
};
