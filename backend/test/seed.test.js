const assert = require('node:assert/strict');
const { test } = require('node:test');

process.env.NODE_ENV = 'production';
delete process.env.ADMIN_USERNAME;
delete process.env.ADMIN_PASSWORD;

const cacheMock = (request, exports) => {
  const filename = require.resolve(request);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
};

const existingAdmin = {
  _id: { toString: () => '507f1f77bcf86cd799439011' },
  email: 'legacy@portfolio.test',
  name: 'Legacy Admin',
  role: 'admin',
  username: undefined,
  password: 'Legacy-Passphrase!1',
  saveCalls: 0,
  async save() {
    this.saveCalls += 1;
  }
};

const modelMock = (name, exports) => cacheMock(`../models/${name}`, exports);

modelMock('User', {
  findOne: async () => existingAdmin,
  exists: async () => false,
  create: async () => {
    throw new Error('A second administrator must not be created.');
  }
});
modelMock('Profile', {
  countDocuments: async () => 1,
  updateOne: async () => {},
  updateMany: async () => {}
});
modelMock('Project', { countDocuments: async () => 1 });
modelMock('Skill', { countDocuments: async () => 1 });
modelMock('Service', { countDocuments: async () => 1 });
modelMock('Experience', { countDocuments: async () => 1 });
modelMock('Testimonial', { countDocuments: async () => 1 });
modelMock('Settings', { countDocuments: async () => 1 });
cacheMock('../storage/dataStore', {
  getAbout: () => ({}),
  getProfile: () => ({
    completedProjects: 45,
    yearsOfExperience: 5,
    technologiesCount: 28,
    clientSatisfaction: 99
  })
});

const { seedDatabaseIfEmpty } = require('../config/seed');

test('seed retains a legacy administrator when ADMIN_USERNAME is absent', async () => {
  const result = await seedDatabaseIfEmpty();
  assert.equal(result, true);
  assert.equal(existingAdmin.saveCalls, 0);
  assert.equal(existingAdmin.username, undefined);
});

test('seed synchronizes configured email and password for an existing administrator', async () => {
  process.env.ADMIN_EMAIL = 'yaseenbalich71@gmail.com';
  process.env.ADMIN_PASSWORD = 'Yasin@123';

  const result = await seedDatabaseIfEmpty();

  assert.equal(result, true);
  assert.equal(existingAdmin.email, process.env.ADMIN_EMAIL);
  assert.equal(existingAdmin.password, process.env.ADMIN_PASSWORD);
  assert.equal(existingAdmin.saveCalls, 1);
});
