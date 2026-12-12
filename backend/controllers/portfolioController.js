const store = require('../storage/dataStore');
const { getMongoStatus } = require('../config/db');
const Profile = require('../models/Profile');
const Skill = require('../models/Skill');
const Service = require('../models/Service');
const Project = require('../models/Project');
const Experience = require('../models/Experience');
const Testimonial = require('../models/Testimonial');
const Settings = require('../models/Settings');

const getFullPortfolio = async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    if (getMongoStatus()) {
      try {
        const [profile, skills, services, projects, experiences, testimonials, settings] = await Promise.all([
          Profile.findOne(),
          Skill.find(),
          Service.find().sort({ order: 1 }),
          Project.find().sort({ order: 1 }),
          Experience.find().sort({ order: 1 }),
          Testimonial.find().sort({ order: 1 }),
          Settings.findOne()
        ]);

        if (profile) {
          return res.json({
            success: true,
            data: {
              profile,
              about: profile.about || {},
              skills,
              services,
              projects,
              experiences,
              testimonials,
              settings: settings || {}
            }
          });
        }
      } catch (mongoErr) {
        console.warn('[Portfolio] MongoDB query failed:', mongoErr.message);
        if (process.env.NODE_ENV === 'production') {
          return res.status(503).json({
            success: false,
            message: 'Portfolio data is temporarily unavailable.'
          });
        }
      }

      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({
          success: false,
          message: 'Portfolio profile is not available in the database.'
        });
      }
    }

    const data = store.getFullPortfolio();
    res.json({
      success: true,
      data
    });
  } catch (error) {
    console.error('[Portfolio Error]:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getFullPortfolio };
