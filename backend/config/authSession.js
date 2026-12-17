const minimumSessionMs = 8 * 60 * 60 * 1000;

const parseDurationMs = (duration) => {
  if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) {
    return duration * 1000;
  }
  if (typeof duration !== 'string') return null;

  const match = /^([1-9]\d*)(s|m|h|d)$/.exec(duration.trim());
  if (!match) return null;

  const units = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000
  };
  return Number(match[1]) * units[match[2]];
};

const resolveSessionConfig = (configuredExpiry = process.env.JWT_EXPIRE) => {
  const configuredDurationMs = parseDurationMs(configuredExpiry);
  if (!configuredDurationMs) {
    throw new Error('JWT_EXPIRE must be a positive duration such as 8h or 30m.');
  }

  const sessionDurationMs = Math.max(configuredDurationMs, minimumSessionMs);
  const jwtExpiry = sessionDurationMs === minimumSessionMs ? '8h' : configuredExpiry;

  return { jwtExpiry, sessionDurationMs };
};

module.exports = { parseDurationMs, resolveSessionConfig };
