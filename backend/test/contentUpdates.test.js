const assert = require('node:assert/strict');
const { test } = require('node:test');

process.env.NODE_ENV = 'production';

const cacheMock = (request, exports) => {
  const filename = require.resolve(request);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
};

const calls = { profileUpdates: [] };
const profileRecord = { about: null };
const modelMocks = {
  Profile: {
    findOne: async () => profileRecord,
    findOneAndUpdate: async (filter, update) => {
      calls.profileUpdates.push({ filter, update });
      if (update.$set?.about) profileRecord.about = update.$set.about;
      if (update['about.stats']) profileRecord.about = { ...profileRecord.about, stats: update['about.stats'] };
      return { ...profileRecord };
    }
  },
  Experience: {
    findByIdAndUpdate: async (id, updates, options) => {
      calls.experienceUpdate = { id, updates, options };
      return { _id: id, ...updates };
    }
  },
  Project: {
    findByIdAndUpdate: async (id, updates, options) => {
      calls.projectUpdate = { id, updates, options };
      return { _id: id, ...updates };
    }
  },
  Testimonial: {
    create: async (data) => {
      calls.testimonialCreate = data;
      return { _id: 'testimonial-id', ...data };
    }
  }
};

cacheMock('../config/db', { getMongoStatus: () => true });
for (const [model, mock] of Object.entries(modelMocks)) {
  cacheMock(`../models/${model}`, mock);
}

const { updateAbout, updateProfile } = require('../controllers/profileController');
const { updateExperience } = require('../controllers/experienceController');
const { updateProject } = require('../controllers/projectController');
const { createTestimonial } = require('../controllers/testimonialController');

const response = () => ({
  statusCode: 200,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  }
});

test('about, experience, project, and testimonial text map to MongoDB fields', async () => {
  const about = {
    title: 'Updated About',
    subtitle: 'Current subtitle',
    bioParagraph1: 'Changed biography',
    bioParagraph2: 'Second paragraph',
    developmentPhilosophy: 'Clear principles',
    journeyStory: 'Career history',
    stats: [
      { label: 'Years Experience', value: '7+', counter: 7 },
      { label: 'Projects Completed', value: '70+', counter: 70 }
    ],
    pillars: []
  };
  const aboutRes = response();
  await updateAbout({ body: about }, aboutRes);
  assert.deepEqual(calls.profileUpdates[0].update.$set.about, about);
  assert.equal(calls.profileUpdates[0].update.$set.yearsOfExperience, 7);
  assert.equal(calls.profileUpdates[0].update.$set.completedProjects, 70);
  assert.deepEqual(aboutRes.body.about, about);

  const profileRes = response();
  await updateProfile({ body: { yearsOfExperience: 6, completedProjects: 60 } }, profileRes);
  assert.equal(calls.profileUpdates[1].update['about.stats'][0].value, '06+');
  assert.equal(profileRes.body.profile.about.stats[0].value, '06+');
  assert.equal(profileRes.body.profile.about.stats[1].value, '60+');

  const id = '507f1f77bcf86cd799439011';
  const experienceRes = response();
  await updateExperience({
    params: { id },
    body: {
      title: 'Updated Engineer',
      organization: 'Updated Company',
      period: '2024–Present',
      description: 'Updated responsibilities'
    }
  }, experienceRes);
  assert.equal(calls.experienceUpdate.updates.description, 'Updated responsibilities');
  assert.equal(experienceRes.body.experience.organization, 'Updated Company');

  const projectRes = response();
  await updateProject({
    params: { id },
    body: {
      title: 'Updated Project',
      description: 'Updated project description',
      technologies: ['React', 'Node.js'],
      githubUrl: 'https://github.com/example/project',
      liveUrl: 'https://example.test'
    }
  }, projectRes);
  assert.deepEqual(calls.projectUpdate.updates.technologies, ['React', 'Node.js']);
  assert.equal(projectRes.body.project.description, 'Updated project description');

  const testimonialRes = response();
  await createTestimonial({
    body: {
      name: 'Client Name',
      designation: 'Product Lead',
      company: 'Client Co.',
      content: 'Updated testimonial text',
      rating: 5
    }
  }, testimonialRes);
  assert.equal(calls.testimonialCreate.name, 'Client Name');
  assert.equal(calls.testimonialCreate.designation, 'Product Lead');
  assert.equal(calls.testimonialCreate.content, 'Updated testimonial text');
  assert.equal('clientName' in calls.testimonialCreate, false);
  assert.equal('feedback' in calls.testimonialCreate, false);
});
