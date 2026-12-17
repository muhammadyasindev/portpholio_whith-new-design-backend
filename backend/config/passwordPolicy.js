const PASSWORD_REQUIREMENT =
  'Password must be at least 8 characters and include uppercase, lowercase, and a symbol.';

const isValidPassword = (password) =>
  typeof password === 'string' &&
  password.length >= 8 &&
  /[a-z]/.test(password) &&
  /[A-Z]/.test(password) &&
  /[^A-Za-z0-9]/.test(password);

module.exports = { isValidPassword, PASSWORD_REQUIREMENT };
