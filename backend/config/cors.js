const productionOrigins = [
  'https://portpholio-whith-new-design-front-e.vercel.app',
  'https://portpholio-whith-new-design-front-e-seven.vercel.app'
];

const normalizeOrigin = (origin) => origin.trim().replace(/\/+$/, '');

const getAllowedOrigins = (env = process.env) => {
  const configuredOrigins = (env.CLIENT_URL || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

  const origins = new Set(
    env.NODE_ENV === 'production'
      ? [...productionOrigins, ...configuredOrigins]
      : [...configuredOrigins, 'http://localhost:5173', 'http://127.0.0.1:5173']
  );

  if (env.NODE_ENV === 'production') {
    const invalidOrigin = [...origins].find((origin) => !origin.startsWith('https://'));
    if (invalidOrigin) {
      throw new Error('Production CLIENT_URL entries must use HTTPS.');
    }
  }

  return [...origins];
};

const isOriginAllowed = (origin, allowedOrigins) =>
  !origin || allowedOrigins.includes(origin);

module.exports = { getAllowedOrigins, isOriginAllowed };
