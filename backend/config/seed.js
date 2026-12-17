const mongoose = require('mongoose');
const User = require('../models/User');
const Profile = require('../models/Profile');
const Project = require('../models/Project');
const Skill = require('../models/Skill');
const Service = require('../models/Service');
const Experience = require('../models/Experience');
const Testimonial = require('../models/Testimonial');
const Settings = require('../models/Settings');
const store = require('../storage/dataStore');
const { isValidPassword, PASSWORD_REQUIREMENT } = require('./passwordPolicy');

const defaultAbout = {
  title: 'About Me',
  subtitle: 'Engineering high-performance software with design-level craftsmanship and architectural rigor.',
  pillars: [
    {
      tag: '01 / ARCHITECTURE',
      title: 'Scalable Systems',
      desc: 'Modular, maintainable codebases with clean architectural patterns, robust REST/GraphQL APIs, and enterprise-grade reliability.'
    },
    {
      tag: '02 / USER EXPERIENCE',
      title: 'Design-Driven Polish',
      desc: 'Obsession with subtle typography hierarchy, 60fps micro-interactions, and intuitive interfaces that make complex software feel effortless.'
    },
    {
      tag: '03 / PRODUCTION GRADE',
      title: 'Full Lifecycle Ownership',
      desc: 'End-to-end delivery from database schema modeling to cloud deployment, containerization, and continuous performance monitoring.'
    }
  ]
};

const initialAbout = () => {
  const savedAbout = store.getAbout() || {};
  const profile = store.getProfile() || {};
  const stats = [
    { label: 'Projects Completed', value: profile.completedProjects ? `${profile.completedProjects}+` : '', counter: profile.completedProjects || 0, desc: 'Web, Mobile & SaaS' },
    { label: 'Years Experience', value: profile.yearsOfExperience ? `${String(profile.yearsOfExperience).padStart(2, '0')}+` : '', counter: profile.yearsOfExperience || 0, desc: 'Production Engineering' },
    { label: 'Technologies Mastered', value: profile.technologiesCount ? `${profile.technologiesCount}+` : '', counter: profile.technologiesCount || 0, desc: 'Modern Architecture' },
    { label: 'Client Satisfaction', value: profile.clientSatisfaction ? `${profile.clientSatisfaction}%` : '', counter: profile.clientSatisfaction || 0, desc: 'Across Global Clients' }
  ];
  return {
    ...defaultAbout,
    ...savedAbout,
    stats: savedAbout.stats || stats,
    pillars: savedAbout.pillars || defaultAbout.pillars
  };
};

const seedDatabaseIfEmpty = async () => {
  try {
    const configuredUsername = process.env.ADMIN_USERNAME?.trim().toLowerCase();
    const configuredEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const configuredPassword = process.env.ADMIN_PASSWORD;
    let existingUser = await User.findOne({ role: 'admin' });

    if (existingUser) {
      let credentialsChanged = false;

      if (!existingUser.username) {
        if (configuredUsername && /^[a-z0-9._-]{3,32}$/.test(configuredUsername)) {
          const usernameInUse = await User.exists({ username: configuredUsername, _id: { $ne: existingUser._id } });
          if (usernameInUse) {
            throw new Error('ADMIN_USERNAME is already assigned to another account.');
          }
          existingUser.username = configuredUsername;
          credentialsChanged = true;
          console.log('[Seed] Existing administrator username migrated.');
        } else {
          console.warn('[Seed] Existing administrator account has no username; retaining it and allowing legacy email login.');
        }
      }

      if (configuredEmail) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configuredEmail)) {
          throw new Error('ADMIN_EMAIL must be a valid email address.');
        }
        const emailInUse = await User.exists({ email: configuredEmail, _id: { $ne: existingUser._id } });
        if (emailInUse) {
          throw new Error('ADMIN_EMAIL is already assigned to another account.');
        }
        if (existingUser.email !== configuredEmail) {
          existingUser.email = configuredEmail;
          credentialsChanged = true;
          console.log('[Seed] Existing administrator email synchronized.');
        }
      }

      if (configuredPassword) {
        if (!isValidPassword(configuredPassword)) {
          throw new Error(PASSWORD_REQUIREMENT);
        }
        existingUser.password = configuredPassword;
        credentialsChanged = true;
      }

      if (credentialsChanged) {
        await existingUser.save({ validateModifiedOnly: true });
      }
      console.log('[Seed] Existing administrator account retained.');
    } else {
      const validConfiguredUsername =
        configuredUsername && /^[a-z0-9._-]{3,32}$/.test(configuredUsername);
      const validConfiguredEmail =
        configuredEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configuredEmail);

      if (
        !validConfiguredUsername &&
        !validConfiguredEmail
      ) {
        throw new Error('A valid ADMIN_USERNAME or ADMIN_EMAIL is required to create the initial administrator.');
      }
      if (!isValidPassword(configuredPassword)) {
        throw new Error(`ADMIN_PASSWORD: ${PASSWORD_REQUIREMENT}`);
      }
      existingUser = await User.create({
        name: validConfiguredUsername ? configuredUsername : configuredEmail,
        username: validConfiguredUsername ? configuredUsername : undefined,
        email: validConfiguredEmail ? configuredEmail : undefined,
        password: configuredPassword,
        role: 'admin'
      });
      console.log('[Seed] Initial administrator account created.');
    }

    const profileCount = await Profile.countDocuments();
    const storedProfile = store.getProfile();
    if (profileCount === 0 && storedProfile) {
      console.log('[Seed] Seeding profile data into MongoDB Atlas...');
      const cleanProfile = { ...storedProfile };
      delete cleanProfile._id;
      cleanProfile.about = initialAbout();
      await Profile.create(cleanProfile);
      console.log('[Seed] Profile seeded successfully.');
    } else if (profileCount > 0) {
      const savedAbout = initialAbout();
      await Profile.updateOne(
        { $or: [{ about: { $exists: false } }, { about: null }] },
        { $set: { about: savedAbout } }
      );
      await Profile.updateMany(
        { 'about.title': { $exists: false } },
        { $set: { 'about.title': savedAbout.title } }
      );
      await Profile.updateMany(
        { 'about.subtitle': { $exists: false } },
        { $set: { 'about.subtitle': savedAbout.subtitle } }
      );
      await Profile.updateMany(
        { 'about.stats': { $exists: false } },
        { $set: { 'about.stats': savedAbout.stats } }
      );
      await Profile.updateMany(
        { 'about.pillars': { $exists: false } },
        { $set: { 'about.pillars': savedAbout.pillars } }
      );
      for (const field of ['headline', 'bioParagraph1', 'bioParagraph2', 'developmentPhilosophy', 'journeyStory']) {
        if (savedAbout[field] !== undefined) {
          await Profile.updateMany(
            { [`about.${field}`]: { $exists: false } },
            { $set: { [`about.${field}`]: savedAbout[field] } }
          );
        }
      }
    }

    const projectCount = await Project.countDocuments();
    if (projectCount === 0) {
      const storedProjects = store.getProjects();
      if (storedProjects && storedProjects.length > 0) {
        console.log(`[Seed] Seeding ${storedProjects.length} projects into MongoDB Atlas...`);
        const cleanProjects = storedProjects.map(p => {
          const item = { ...p };
          delete item._id;
          return item;
        });
        await Project.insertMany(cleanProjects);
        console.log('[Seed] Projects seeded successfully.');
      }
    }

    const skillCount = await Skill.countDocuments();
    if (skillCount === 0) {
      const storedSkills = store.getSkills();
      if (storedSkills && storedSkills.length > 0) {
        console.log(`[Seed] Seeding ${storedSkills.length} skills into MongoDB Atlas...`);
        const cleanSkills = storedSkills.map(s => {
          const item = { ...s };
          delete item._id;
          return item;
        });
        await Skill.insertMany(cleanSkills);
        console.log('[Seed] Skills seeded successfully.');
      }
    }

    const serviceCount = await Service.countDocuments();
    if (serviceCount === 0) {
      const storedServices = store.getServices();
      if (storedServices && storedServices.length > 0) {
        console.log(`[Seed] Seeding ${storedServices.length} services into MongoDB Atlas...`);
        const cleanServices = storedServices.map(s => {
          const item = { ...s };
          delete item._id;
          return item;
        });
        await Service.insertMany(cleanServices);
        console.log('[Seed] Services seeded successfully.');
      }
    }

    const expCount = await Experience.countDocuments();
    if (expCount === 0) {
      const storedExp = store.getExperiences();
      if (storedExp && storedExp.length > 0) {
        console.log(`[Seed] Seeding ${storedExp.length} experience/education records into MongoDB Atlas...`);
        const cleanExp = storedExp.map(e => {
          const item = { ...e };
          delete item._id;
          return item;
        });
        await Experience.insertMany(cleanExp);
        console.log('[Seed] Experiences seeded successfully.');
      }
    }

    const testimonialCount = await Testimonial.countDocuments();
    if (testimonialCount === 0) {
      const storedTestimonials = store.getTestimonials();
      if (storedTestimonials && storedTestimonials.length > 0) {
        const cleanTestimonials = storedTestimonials.map((testimonial) => {
          const item = { ...testimonial };
          delete item._id;
          item.name = item.name || item.clientName;
          item.designation = item.designation || item.role || 'Client';
          item.content = item.content || item.feedback || '';
          delete item.clientName;
          delete item.role;
          delete item.feedback;
          return item;
        });
        await Testimonial.insertMany(cleanTestimonials);
        console.log(`[Seed] Migrated ${cleanTestimonials.length} testimonials into MongoDB.`);
      }
    }

    const settingsCount = await Settings.countDocuments();
    if (settingsCount === 0) {
      const storedSettings = store.getSettings();
      console.log('[Seed] Seeding site settings into MongoDB Atlas...');
      const cleanSettings = { ...storedSettings };
      delete cleanSettings._id;
      await Settings.create(cleanSettings);
      console.log('[Seed] Settings seeded successfully.');
    }

    console.log('[Seed] MongoDB Atlas database verification & synchronization complete.');
    return true;
  } catch (err) {
    console.error('[Seed Error] Database initialization failed:', err.message);
    throw err;
  }
};

module.exports = { seedDatabaseIfEmpty };
